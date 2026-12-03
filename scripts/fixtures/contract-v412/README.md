# contract-v412 fixtures

One example per new or changed v4.12.0 response (package A), with the values
of CONTRACT.md §1–§8. Where the contract's example was not valid JSON (an
ellipsis, "…24 ints", "(40 hex)"), the fixture fills it with a valid value of
the same shape. Packages B and C read these after A merges; the shapes are the
real routes' (see scripts/test-computers-route.js, test-sessions-route.js,
test-originals-route.js, test-raw-names.js, test-health-background.js).
