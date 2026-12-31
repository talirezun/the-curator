/* clock-sweep.c: the wall clock, SHIFT seconds ahead, for every process that loads this file.
 * Built and used by clock-sweep.mjs only (Linux, glibc). The file times move with the clock, so a file written
 * "now" is not SHIFT seconds old; a time a program sets is read back as it was set. Monotonic clocks and timers stay. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <stdarg.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>
#pragma GCC diagnostic ignored "-Wnonnull"

static long raw(long n, long a, long b, long c, long d, long e, long f) {
  static long (*real)(long, ...);
  if (!real) real = dlsym(RTLD_NEXT, "syscall");
  return real(n, a, b, c, d, e, f);
}

int clock_gettime(clockid_t id, struct timespec *t) {
  static int (*real)(clockid_t, struct timespec *);
  if (!real) real = dlsym(RTLD_NEXT, "clock_gettime");
  int r = real(id, t);
  if (!r && (id == CLOCK_REALTIME || id == CLOCK_REALTIME_COARSE)) t->tv_sec += SHIFT;
  return r;
}
int gettimeofday(struct timeval *restrict t, void *restrict z) {
  (void)z;
  struct timespec s;
  if (clock_gettime(CLOCK_REALTIME, &s)) return -1;
  if (t) { t->tv_sec = s.tv_sec; t->tv_usec = s.tv_nsec / 1000; }
  return 0;
}
time_t time(time_t *out) {
  struct timespec s;
  clock_gettime(CLOCK_REALTIME, &s);
  if (out) *out = s.tv_sec;
  return s.tv_sec;
}
int timespec_get(struct timespec *t, int base) { return base == TIME_UTC && !clock_gettime(CLOCK_REALTIME, t) ? base : 0; }

/* read a file's times */
static int moved(int r, struct stat *s) {
  if (!r) { s->st_atim.tv_sec += SHIFT; s->st_mtim.tv_sec += SHIFT; s->st_ctim.tv_sec += SHIFT; }
  return r;
}
int fstatat(int d, const char *restrict p, struct stat *restrict s, int f) { return moved(raw(SYS_newfstatat, d, (long)p, (long)s, f, 0, 0), s); }
int stat(const char *restrict p, struct stat *restrict s) { return fstatat(AT_FDCWD, p, s, 0); }
int lstat(const char *restrict p, struct stat *restrict s) { return fstatat(AT_FDCWD, p, s, AT_SYMLINK_NOFOLLOW); }
int fstat(int d, struct stat *s) { return moved(raw(SYS_fstat, d, (long)s, 0, 0, 0, 0), s); }
int fstatat64(int d, const char *restrict p, struct stat64 *restrict s, int f) { return fstatat(d, p, (struct stat *)s, f); }
int stat64(const char *restrict p, struct stat64 *restrict s) { return stat(p, (struct stat *)s); }
int lstat64(const char *restrict p, struct stat64 *restrict s) { return lstat(p, (struct stat *)s); }
int fstat64(int d, struct stat64 *s) { return fstat(d, (struct stat *)s); }
int __xstat(int v, const char *p, struct stat *s) { (void)v; return stat(p, s); }
int __lxstat(int v, const char *p, struct stat *s) { (void)v; return lstat(p, s); }
int __fxstat(int v, int d, struct stat *s) { (void)v; return fstat(d, s); }
int __xstat64(int v, const char *p, struct stat64 *s) { (void)v; return stat64(p, s); }
int __lxstat64(int v, const char *p, struct stat64 *s) { (void)v; return lstat64(p, s); }
int __fxstat64(int v, int d, struct stat64 *s) { (void)v; return fstat64(d, s); }
int statx(int d, const char *restrict p, int f, unsigned m, struct statx *restrict s) {
  int r = raw(SYS_statx, d, (long)p, f, m, (long)s, 0);
  if (!r) { s->stx_atime.tv_sec += SHIFT; s->stx_btime.tv_sec += SHIFT; s->stx_ctime.tv_sec += SHIFT; s->stx_mtime.tv_sec += SHIFT; }
  return r;
}

/* set a file's times */
int utimensat(int d, const char *p, const struct timespec t[2], int f) {
  struct timespec u[2];
  if (t) for (int i = 0; i < 2; i++) { u[i] = t[i]; if (t[i].tv_nsec != UTIME_NOW && t[i].tv_nsec != UTIME_OMIT) u[i].tv_sec -= SHIFT; }
  return raw(SYS_utimensat, d, (long)p, (long)(t ? u : 0), f, 0, 0);
}
int futimens(int d, const struct timespec t[2]) { return utimensat(d, 0, t, 0); }
static int micro(int d, const char *p, const struct timeval t[2], int f) {
  struct timespec u[2];
  if (t) for (int i = 0; i < 2; i++) { u[i].tv_sec = t[i].tv_sec; u[i].tv_nsec = t[i].tv_usec * 1000; }
  return utimensat(d, p, t ? u : 0, f);
}
int utimes(const char *p, const struct timeval t[2]) { return micro(AT_FDCWD, p, t, 0); }
int lutimes(const char *p, const struct timeval t[2]) { return micro(AT_FDCWD, p, t, AT_SYMLINK_NOFOLLOW); }
int futimes(int d, const struct timeval t[2]) { return micro(d, 0, t, 0); }
struct utimbuf { time_t actime, modtime; };
int utime(const char *p, const struct utimbuf *t) {
  struct timeval u[2];
  if (t) { u[0] = (struct timeval){ t->actime, 0 }; u[1] = (struct timeval){ t->modtime, 0 }; }
  return utimes(p, t ? u : 0);
}

/* Node (libuv) asks for a file's times, and for the clock, through syscall() */
long syscall(long n, ...) {
  va_list v; va_start(v, n);
  long a = va_arg(v, long), b = va_arg(v, long), c = va_arg(v, long), d = va_arg(v, long), e = va_arg(v, long), f = va_arg(v, long);
  va_end(v);
  if (n == SYS_statx) return statx(a, (const char *)b, c, d, (struct statx *)e);
  if (n == SYS_clock_gettime) return clock_gettime(a, (struct timespec *)b);
  if (n == SYS_utimensat) return utimensat(a, (const char *)b, (const struct timespec *)c, d);
  return raw(n, a, b, c, d, e, f);
}
