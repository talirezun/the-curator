import { WorkerEntrypoint } from "cloudflare:workers";

//#region src/oauth-capabilities.ts
const OAUTH_SCOPE_TOKEN_PATTERN = /^[\x21\x23-\x5B\x5D-\x7E]+$/;
/**
* The OAuth error redirect back to a client (RFC 6749 §4.1.2.1): `error`, an optional
* `error_description`, the client's `state`, and `iss` (RFC 9207). Pass only a request the
* library validated, from `parseAuthRequest()`, `finishUpstream()` or `approveConsent()`,
* never one rebuilt from user input.
*
* ```ts
* if (new URL(req.url).searchParams.get('error')) {
*   return Response.redirect(authorizationErrorRedirect(original, 'access_denied'), 302);
* }
* ```
*/
function authorizationErrorRedirect(request, code, description) {
	const redirect = new URL(request.redirectUri);
	for (const key of ERROR_RESPONSE_PARAMETERS) redirect.searchParams.delete(key);
	redirect.searchParams.set("error", code);
	if (description) redirect.searchParams.set("error_description", description);
	if (request.state) redirect.searchParams.set("state", request.state);
	if (request.issuer) redirect.searchParams.set("iss", request.issuer);
	return redirect.href;
}
const ERROR_RESPONSE_PARAMETERS = [
	"error",
	"error_description",
	"error_uri",
	"state",
	"iss"
];
/**
* Expected authorization-request validation failure. Absence of `redirectUri`
* means a caller MUST render locally and MUST NOT redirect.
*/
var AuthorizationError = class extends Error {
	constructor(code, options) {
		super(options.description);
		this.name = "AuthorizationError";
		this.code = code;
		this.description = options.description;
		this.redirectUri = options.redirectUri;
		this.state = options.state;
		this.issuer = options.issuer;
		this.redirectTo = options.redirectUri ? safeErrorRedirect(code, options) : void 0;
	}
};
/** The error redirect, or undefined when the registered URI can't be parsed: render locally then. */
function safeErrorRedirect(code, options) {
	try {
		return authorizationErrorRedirect({
			redirectUri: options.redirectUri,
			state: options.state,
			issuer: options.issuer
		}, code, options.description);
	} catch {
		return;
	}
}
/** @internal Attach context after exact client redirect validation succeeds. */
function withAuthorizationRedirect(error, redirectUri, state, issuer) {
	return new AuthorizationError(error.code, {
		description: error.description,
		redirectUri,
		state,
		issuer
	});
}
function buildOAuthServerCapabilities(options) {
	return {
		grantTypes: [
			"authorization_code",
			"refresh_token",
			...options.allowTokenExchangeGrant ? ["urn:ietf:params:oauth:grant-type:token-exchange"] : [],
			...options.enterpriseManagedAuthorization ? ["urn:ietf:params:oauth:grant-type:jwt-bearer"] : []
		],
		responseTypes: ["code"],
		tokenEndpointAuthMethods: [
			"client_secret_basic",
			"client_secret_post",
			"none"
		],
		codeChallengeMethods: ["S256"],
		allowPrivateUseRedirectUris: options.allowPrivateUseRedirectUris
	};
}
function validateClientCapabilities(server, client) {
	if (!server.tokenEndpointAuthMethods.includes(client.tokenEndpointAuthMethod)) throw new Error(`Unsupported token_endpoint_auth_method: ${client.tokenEndpointAuthMethod}`);
	const unsupportedGrant = client.grantTypes.find((grantType) => !server.grantTypes.includes(grantType));
	if (unsupportedGrant) throw new Error(`Unsupported grant_type: ${unsupportedGrant}`);
	const unsupportedResponse = client.responseTypes.find((responseType) => !server.responseTypes.includes(responseType));
	if (unsupportedResponse) throw new Error(`Unsupported response_type: ${unsupportedResponse}`);
	if (client.grantTypes.includes("authorization_code") !== client.responseTypes.includes("code")) throw new Error("grant_types authorization_code and response_types code must be registered together");
}
const SHARED_SECRET_TOKEN_ENDPOINT_AUTH_METHODS = new Set([
	"client_secret_basic",
	"client_secret_post",
	"client_secret_jwt"
]);
function negotiateTokenEndpointAuthMethod(options) {
	const { acceptedMethods, defaultMethod, preferredMethod, supportedMethods, context } = options;
	if (preferredMethod !== void 0 && supportedMethods !== void 0 && !supportedMethods.includes(preferredMethod)) throw new Error("token_endpoint_auth_method must be included in token_endpoint_auth_methods_supported");
	const advertisedMethods = supportedMethods ?? [preferredMethod ?? defaultMethod];
	const effectiveMethod = preferredMethod !== void 0 && acceptedMethods.includes(preferredMethod) ? preferredMethod : acceptedMethods.find((method) => advertisedMethods.includes(method));
	if (effectiveMethod !== void 0) return effectiveMethod;
	const advertised = [...new Set([...preferredMethod === void 0 ? [] : [preferredMethod], ...advertisedMethods])];
	throw new Error(`${context} does not support an accepted token endpoint authentication method. Supported methods: ${acceptedMethods.join(", ")}. Client advertised: ${advertised.length > 0 ? advertised.join(", ") : "(none)"}`);
}
/** Asymmetric method a CIMD client may use when its document supplies usable keys. */
const PRIVATE_KEY_JWT = "private_key_jwt";
/**
* Every token endpoint authentication method a CIMD client may use with this server, in the
* server's order of preference.
*
* A metadata document has no registration response, so the client learns nothing about which
* method this server picked. It chooses one per request from this server's metadata. So every
* method both sides support stays usable: a document that offers `none` and `private_key_jwt`
* (ChatGPT's does) works with either, and a document that offers only `private_key_jwt` must
* use it.
*/
function negotiateCimdTokenEndpointAuthMethods(server, preferredMethod, supportedMethods, privateKeyJwt) {
	if (preferredMethod !== void 0 && SHARED_SECRET_TOKEN_ENDPOINT_AUTH_METHODS.has(preferredMethod)) throw new Error(`CIMD clients cannot use symmetric token endpoint authentication method: ${preferredMethod}`);
	if (preferredMethod !== void 0 && supportedMethods !== void 0 && !supportedMethods.includes(preferredMethod)) throw new Error("token_endpoint_auth_method must be included in token_endpoint_auth_methods_supported");
	const acceptedMethods = [...server.tokenEndpointAuthMethods.filter((method) => !SHARED_SECRET_TOKEN_ENDPOINT_AUTH_METHODS.has(method)), ...privateKeyJwt ? [PRIVATE_KEY_JWT] : []];
	const advertisedMethods = supportedMethods ?? [preferredMethod ?? "none"];
	const methods = acceptedMethods.filter((method) => advertisedMethods.includes(method));
	if (methods.length > 0) return methods;
	const advertised = [...new Set([...preferredMethod === void 0 ? [] : [preferredMethod], ...advertisedMethods])];
	throw new Error(`CIMD client does not support an accepted token endpoint authentication method. Supported methods: ${acceptedMethods.join(", ")}. Client advertised: ${advertised.length > 0 ? advertised.join(", ") : "(none)"}`);
}
/**
* Negotiates choice-valued authentication metadata and narrows requested grant
* types to the subset this server implements. RFC 7591 §3.2.1 allows a server
* to ignore unsupported requested values, and a client that asks for an extra
* flow alongside the ones this server runs (VS Code declares
* `urn:ietf:params:oauth:grant-type:device_code` next to authorization code
* and refresh grants) is more useful registered for the supported subset than
* refused outright. Response type validation stays strict: an unsupported
* response_type is still a registration error, and so is a request whose
* supported grant set ends up empty, because the client could then never
* complete a flow.
*/
function negotiateDynamicClientRegistrationCapabilities(server, client) {
	const grantTypes = client.grantTypes.filter((grantType) => server.grantTypes.includes(grantType));
	if (grantTypes.length === 0) throw new Error(`No supported grant types requested. This server supports: ${server.grantTypes.join(", ")}`);
	const effective = {
		grantTypes,
		responseTypes: [...client.responseTypes],
		tokenEndpointAuthMethod: negotiateTokenEndpointAuthMethod({
			acceptedMethods: server.tokenEndpointAuthMethods,
			defaultMethod: "client_secret_basic",
			preferredMethod: client.tokenEndpointAuthMethod,
			supportedMethods: client.tokenEndpointAuthMethodsSupported,
			context: "Client"
		})
	};
	validateClientCapabilities(server, effective);
	return effective;
}
/**
* Selects the capabilities from a Client ID Metadata Document that this
* authorization server supports. CIMD documents may advertise extension
* capabilities alongside the flow used with this server, so unsupported grant
* and response types are omitted from the effective client metadata instead of
* invalidating an otherwise usable client.
*
* The effective subset is still checked for grant/response consistency, and
* token endpoint authentication must have a mutually supported method.
*/
function negotiateCimdClientCapabilities(server, client, options = { privateKeyJwt: false }) {
	const tokenEndpointAuthMethods = negotiateCimdTokenEndpointAuthMethods(server, client.tokenEndpointAuthMethod, client.tokenEndpointAuthMethodsSupported, options.privateKeyJwt);
	const effective = {
		grantTypes: client.grantTypes.filter((grantType) => server.grantTypes.includes(grantType)),
		responseTypes: client.responseTypes.filter((responseType) => server.responseTypes.includes(responseType)),
		tokenEndpointAuthMethod: tokenEndpointAuthMethods[0],
		tokenEndpointAuthMethods
	};
	validateClientCapabilities({
		...server,
		tokenEndpointAuthMethods: [...server.tokenEndpointAuthMethods, PRIVATE_KEY_JWT]
	}, effective);
	return effective;
}
function validateAuthorizationResponseType(server, responseType, clientResponseTypes) {
	if (!responseType) throw new AuthorizationError("invalid_request", { description: "response_type is required" });
	if (!server.responseTypes.includes(responseType)) throw new AuthorizationError("unsupported_response_type", { description: `The authorization server does not support response_type ${responseType}` });
	if (!(clientResponseTypes ?? ["code"]).includes(responseType)) throw new AuthorizationError("unauthorized_client", { description: `The client is not registered for response_type ${responseType}` });
}
/** Parse a PKCE method, applying RFC 7636's default of `plain`. */
function normalizePkceCodeChallengeMethod(method) {
	const effectiveMethod = method ?? "plain";
	if (effectiveMethod !== "plain" && effectiveMethod !== "S256") throw new AuthorizationError("invalid_request", { description: `Unsupported PKCE code_challenge_method: ${effectiveMethod}` });
	return effectiveMethod;
}
/** Require a syntactically valid PKCE method that the server advertises. */
function validatePkceCodeChallengeMethod(server, method) {
	const effectiveMethod = normalizePkceCodeChallengeMethod(method);
	if (!server.codeChallengeMethods.includes(effectiveMethod)) throw new AuthorizationError("invalid_request", { description: "The plain PKCE method is not allowed. Use S256 instead." });
	return effectiveMethod;
}
/** Validate authorization-request PKCE against server and client capabilities. */
function validateAuthorizationPkce(server, request, client) {
	if (request.codeChallenge) {
		validatePkceCodeChallengeMethod(server, request.codeChallengeMethod);
		return;
	}
	if (request.codeChallengeMethod) throw new AuthorizationError("invalid_request", { description: "PKCE code_challenge is required when code_challenge_method is provided." });
	if (request.responseType === "code" && client.tokenEndpointAuthMethod === "none") throw new AuthorizationError("invalid_request", { description: "Public clients must use PKCE with the authorization code flow." });
}
function validateAuthorizationServerScopes(scopes) {
	if (!scopes) return;
	if (scopes.some((scope) => !isValidOAuthScopeToken(scope))) throw new TypeError("scopesSupported must contain valid OAuth scope tokens");
	if (new Set(scopes).size !== scopes.length) throw new TypeError("scopesSupported must not contain duplicate values");
}
function isValidOAuthScopeToken(scopeToken) {
	return OAUTH_SCOPE_TOKEN_PATTERN.test(scopeToken);
}

//#endregion
//#region package.json
var version = "1.5.0";

//#endregion
//#region src/oauth-http.ts
/**
* HTTP details shared by the authorization-server host (`OAuthProvider`, `OAuthAuthorizationServer`)
* and the resource-server host (`OAuthResourceServer`), so the two can't drift apart.
*/
/**
* `User-Agent` sent on the library's own outbound fetches (EMA JWKS, Client ID Metadata Documents).
* Workers' `fetch` sends none by default, and common WAF rule sets (AWS WAF's `NoUserAgent_HEADER`,
* for one) block requests without it, so an IdP or client behind one would answer `403`. The RFC 9110
* product token carries the release, and the comment points an operator at who is calling.
*/
const OUTBOUND_USER_AGENT = `workers-oauth-provider/${version} (+https://github.com/cloudflare/workers-oauth-provider)`;
/**
* Whether a response came from anywhere but the URL that was asked for: a 3xx returned by a
* `redirect: 'manual'` fetch, or a response the runtime reached by following a redirect anyway.
* Fetches whose URL is an identity (Client ID Metadata Documents, a CIMD client's `jwks_uri`)
* refuse both, so a host the client doesn't control can't vouch for content served by another.
*/
function isRedirectResponse(response) {
	return response.redirected || response.status >= 300 && response.status < 400;
}
/**
* Adds CORS headers for a browser client. The request's `Origin` is reflected: bearer tokens are
* not ambient credentials, so any origin may present one it holds. Browser OAuth and MCP clients
* need `WWW-Authenticate` (discovery, step-up) and `Retry-After` (backoff) exposed. Headers the
* response already carries are kept, so an API handler can narrow who may read its responses.
* Preflights (`OPTIONS`) are answered by the hosts before any handler runs and stay permissive, so
* an MCP client's preflight always succeeds; the browser enforces the handler's policy on the actual
* response, and sending the request carries no ambient credential to abuse.
*/
function withCorsHeaders(response, request) {
	const origin = request.headers.get("Origin");
	if (!origin) return response;
	const cors = new Response(response.body, response);
	const setUnlessPresent = (name, value) => {
		if (!cors.headers.has(name)) cors.headers.set(name, value);
	};
	setUnlessPresent("Access-Control-Allow-Origin", origin);
	setUnlessPresent("Access-Control-Allow-Methods", "*");
	setUnlessPresent("Access-Control-Allow-Headers", "Authorization, *");
	setUnlessPresent("Access-Control-Max-Age", "86400");
	appendHeaderValue(cors.headers, "Vary", "Origin");
	appendHeaderValue(cors.headers, "Access-Control-Expose-Headers", "WWW-Authenticate");
	appendHeaderValue(cors.headers, "Access-Control-Expose-Headers", "Retry-After");
	return cors;
}
/** Adds `value` to a comma-separated header unless it's already there (case-insensitively). */
function appendHeaderValue(headers, name, value) {
	const values = (headers.get(name) ?? "").split(",").map((item) => item.trim()).filter(Boolean);
	if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) values.push(value);
	headers.set(name, values.join(", "));
}
/**
* A resource's required scopes: `requiredScopes`, or the deprecated `resourceMetadata.scopes_supported`
* it replaces. Both at once is ambiguous and refused.
*/
function resolveRequiredScopes(requiredScopes, deprecatedScopesSupported) {
	if (requiredScopes !== void 0 && deprecatedScopesSupported !== void 0) throw new TypeError("Set requiredScopes only: resourceMetadata.scopes_supported is deprecated in its favour");
	const scopes = requiredScopes ?? deprecatedScopesSupported;
	return scopes === void 0 ? void 0 : [...scopes];
}
/**
* The scopes a protected resource advertises and challenges with: deduplicated, and without
* `offline_access`, which is an authorization-server capability rather than a resource requirement.
*/
function baselineResourceScopes(scopes) {
	return [...new Set(scopes)].filter((scope) => scope !== "offline_access");
}

//#endregion
//#region src/oauth-error.ts
/**
* The OAuth error your code throws to the library, to answer with a standard OAuth error instead
* of a generic failure. It is honoured in two places:
*
* - **`tokenExchangeCallback`** (token endpoint): the response is `{ error, error_description }`
*   with `statusCode` (default `400`) and `headers`. `invalid_grant` also revokes the grant.
*   Anything else thrown is a `500`.
* - **`OAuthResourceServer`'s `validateToken`**: `invalid_token` is a `401` and
*   `insufficient_scope` a `403`, each with a Bearer challenge (the latter naming
*   `requiredScopes`); any other code keeps `statusCode` and `headers`, such as `429` with
*   `Retry-After`. Anything else thrown is a `503`.
*
* Unexpected failures stay visible that way: the library doesn't catch everything and return 400.
* (`OAuthProvider`'s `resolveExternalToken` uses `ExternalTokenError` instead.)
*
* @example
* ```ts
* import { OAuthError } from '@cloudflare/workers-oauth-provider';
*
* tokenExchangeCallback: async (options) => {
*   if (options.grantType === 'refresh_token') {
*     // refreshUpstream() may throw OAuthError from any depth
*     return { newProps: await refreshUpstream(options.props) };
*   }
* }
*
* async function refreshUpstream(props) {
*   const res = await fetch(...);
*   if (res.status === 401) {
*     // invalid_grant can never recover: the provider also revokes this grant and its tokens.
*     throw new OAuthError('invalid_grant', { description: 'upstream refresh token is invalid' });
*   }
*   if (res.status === 429) {
*     // Mirror upstream's Retry-After if present, otherwise pick a default.
*     throw new OAuthError('temporarily_unavailable', {
*       description: 'upstream rate limited',
*       statusCode: 429,
*       headers: { 'Retry-After': res.headers.get('retry-after') ?? '60' },
*     });
*   }
*   return await res.json();
* }
* ```
*/
var OAuthError = class extends Error {
	constructor(code, options) {
		super(options.description);
		this.name = "OAuthError";
		this.code = code;
		this.options = {
			...options,
			statusCode: options.statusCode ?? 400
		};
		this.description = this.options.description;
		this.statusCode = this.options.statusCode;
		this.headers = this.options.headers;
		this.requiredScopes = this.options.requiredScopes;
	}
};

//#endregion
//#region src/ema/constants.ts
/**
* Constants for MCP Enterprise-Managed Authorization (EMA).
*
* Co-located so that anyone touching the EMA code path sees every magic
* number in one place. Public-facing defaults can be overridden via
* `EmaOptions`.
*/
/**
* JWT `typ` header value required for ID-JAG assertions (RFC 8725 §3.11). Compared
* case-insensitively, with or without the `application/` prefix (RFC 7515 §4.1.9).
*/
const EMA_ID_JAG_JWT_TYPE = "oauth-id-jag+jwt";
/**
* Grant-profile URN advertised in `authorization_grant_profiles_supported`
* when EMA is configured (MCP Enterprise-Managed Authorization spec).
*/
const EMA_ID_JAG_GRANT_PROFILE = "urn:ietf:params:oauth:grant-profile:id-jag";
/** Maximum compact JWT assertion size accepted at the token endpoint. */
const EMA_MAX_JWT_BYTES = 16 * 1024;
/**
* Maximum JWKS response size accepted from a trusted enterprise IdP. Sized for an IdP that
* publishes ML-DSA keys (an ML-DSA-87 public JWK is about 3.5 KB) next to its classical ones.
*/
const EMA_JWKS_MAX_SIZE_BYTES = 128 * 1024;
/** Most trusted-issuer JWKS kept in the per-isolate cache. The oldest entry is evicted past it. */
const EMA_JWKS_CACHE_MAX_ENTRIES = 256;
/** Request timeout for JWKS fetches. */
const EMA_JWKS_FETCH_TIMEOUT_MS = 1e4;
/** Default JWKS cache TTL. */
const EMA_DEFAULT_JWKS_CACHE_TTL_SECONDS = 300;
/** Default allowed clock skew for ID-JAG time claim validation. */
const EMA_DEFAULT_CLOCK_SKEW_SECONDS = 60;
/** Default maximum accepted ID-JAG lifetime. */
const EMA_DEFAULT_MAX_ASSERTION_LIFETIME_SECONDS = 300;
/**
* Minimum cool-down between JWKS force-refreshes per issuer.
* Defends against attackers that send many assertions with random `kid`
* values to amplify load on the IdP's JWKS endpoint.
*/
const EMA_JWKS_FORCE_REFRESH_COOLDOWN_SECONDS = 30;
/** Floor for the `jti` replay marker's KV TTL; KV rejects a sub-60s expiration. */
const EMA_JTI_MIN_TTL_SECONDS = 60;
/** Default JWT signing algorithm assumed for a trusted issuer. */
const EMA_DEFAULT_JWT_ALGORITHM = "RS256";
/**
* ML-DSA (FIPS 204) JWS algorithms from RFC 9964. Workers verifies them only with the
* `webcrypto_modern_algorithms` compatibility flag; availability is detected per request.
*/
const EMA_ML_DSA_JWT_ALGORITHMS = [
	"ML-DSA-44",
	"ML-DSA-65",
	"ML-DSA-87"
];
/** JWT signing algorithms supported by the built-in WebCrypto verifier. */
const EMA_SUPPORTED_JWT_ALGORITHMS = new Set([
	"RS256",
	"RS384",
	"RS512",
	"PS256",
	"ES256",
	"ES384",
	...EMA_ML_DSA_JWT_ALGORITHMS
]);

//#endregion
//#region src/ema/result.ts
const ok = (value) => ({
	ok: true,
	value
});
const err = (error) => ({
	ok: false,
	error
});
/**
* Map an internal `EmaValidationError` to its public OAuth error code and
* description. Most validation failures collapse to a single generic message
* to avoid leaking which check failed to attackers probing the IdP. The
* exceptions are RFC-prescribed distinct codes (`invalid_target` for
* RFC 8707 resource issues, `invalid_request` for malformed input).
*/
function emaErrorToWire(e) {
	switch (e.reason) {
		case "assertion_missing": return {
			code: "invalid_request",
			message: "assertion is required"
		};
		case "invalid_scope_param": return {
			code: "invalid_request",
			message: "Invalid scope parameter format"
		};
		case "scope_not_granted": return {
			code: "invalid_scope",
			message: "None of the requested scopes can be granted"
		};
		case "resource_invalid":
		case "resource_mismatch": return {
			code: "invalid_target",
			message: "Invalid resource"
		};
		case "mapper_denied":
		case "mapper_threw": return {
			code: "invalid_grant",
			message: "Assertion was not authorized"
		};
		case "invalid_mapped_user": return {
			code: "invalid_grant",
			message: "Invalid mapped user"
		};
		case "invalid_mapped_scope": return {
			code: "invalid_grant",
			message: "Invalid mapped scope"
		};
		case "invalid_mapped_props": return {
			code: "invalid_grant",
			message: "Invalid mapped props"
		};
		case "invalid_mapped_ttl": return {
			code: "invalid_grant",
			message: "Invalid access token TTL"
		};
		case "assertion_expired_after_processing": return {
			code: "invalid_grant",
			message: "Assertion has expired"
		};
		case "assertion_too_large":
		case "assertion_malformed":
		case "invalid_typ":
		case "invalid_alg":
		case "alg_unavailable":
		case "issuer_not_trusted":
		case "self_issued":
		case "no_matching_key":
		case "signature_failed":
		case "jwks_fetch_failed":
		case "invalid_claim":
		case "aud_mismatch":
		case "unsupported_claim":
		case "expired":
		case "iat_in_future":
		case "nbf_in_future":
		case "lifetime_too_long":
		case "replayed":
		case "client_id_mismatch": return {
			code: "invalid_grant",
			message: "Invalid assertion"
		};
	}
}

//#endregion
//#region src/ema/util.ts
/**
* Tiny utility helpers used by EMA adapters.
*
* Lives in `src/ema/util.ts` rather than `src/util.ts` to keep the EMA
* module self-contained — the main `oauth-provider.ts` reaches into here
* only through the adapters' public interfaces.
*/
/** SHA-256 a string and return its hex digest. */
async function sha256Hex$1(input) {
	const data = new TextEncoder().encode(input);
	const buffer = await crypto.subtle.digest("SHA-256", data);
	return Array.from(new Uint8Array(buffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

//#endregion
//#region src/ema/jti.ts
/**
* Default `EmaJtiStore`: KV-backed `jti` replay marker.
*
* KV is eventually-consistent and does not provide compare-and-set, so two
* concurrent requests with the same `jti` can both observe "not seen" and
* succeed — the trade-off accepted here. Surrounding claim checks
* (signature, `exp`, `nbf`, `aud`, `resource`, client binding) constrain
* the practical attack window.
*/
/** Storage key prefix for replay markers. Stable across versions. */
const EMA_JTI_KV_PREFIX = "enterprise-jti:";
/**
* Create the default KV-backed JTI store. KV TTL handles cleanup.
*
* @param keyPrefix Storage key prefix, so each kind of assertion keeps its own replay namespace.
*/
function createKvJtiStore(keyPrefix = EMA_JTI_KV_PREFIX) {
	return { async markUsed({ issuer, jti, exp, now, env }) {
		const ttl = Math.max(EMA_JTI_MIN_TTL_SECONDS, exp - now);
		const key = `${keyPrefix}${await sha256Hex$1(`${issuer}\n${jti}`)}`;
		if (await env.OAUTH_KV.get(key)) return err({
			reason: "replayed",
			jti
		});
		await env.OAUTH_KV.put(key, "1", { expirationTtl: ttl });
		return ok(void 0);
	} };
}

//#endregion
//#region src/ema/jwks.ts
/**
* Default `EmaJwksProvider`: fetches IdP signing keys with caching and a
* force-refresh cool-down. The cool-down defends against attackers that
* spam random `kid` values to amplify load on the IdP's JWKS endpoint.
*
* The cache lives inside the returned provider closure, so each
* `OAuthProvider` instance has its own cache — no cross-instance bleed.
*/
/** Create the default JWKS provider — a closure with its own private cache. */
function createDefaultJwksProvider(opts = {}) {
	const cache = /* @__PURE__ */ new Map();
	const cacheTtl = opts.cacheTtlSeconds ?? EMA_DEFAULT_JWKS_CACHE_TTL_SECONDS;
	const maxSizeBytes = opts.maxSizeBytes ?? EMA_JWKS_MAX_SIZE_BYTES;
	return { async fetch(issuer, { forceRefresh, now }) {
		const cacheKey = `${issuer.issuer}\n${issuer.jwksUri}`;
		const cached = cache.get(cacheKey);
		if (!forceRefresh && cached && cached.expiresAt > now) return ok(cached.jwks);
		if (forceRefresh && cached && cached.nextForceRefreshAllowedAt > now) return ok(cached.jwks);
		const downloaded = await downloadJwks(issuer.jwksUri, {
			bypassHttpCache: forceRefresh,
			maxSizeBytes,
			refuseRedirects: opts.refuseRedirects ?? false
		});
		if (!downloaded.ok) {
			if (forceRefresh && cached) cached.nextForceRefreshAllowedAt = now + EMA_JWKS_FORCE_REFRESH_COOLDOWN_SECONDS;
			return downloaded;
		}
		const jwks = downloaded.value;
		cache.delete(cacheKey);
		if (opts.maxEntries !== void 0 && cache.size >= opts.maxEntries) {
			const oldest = cache.keys().next();
			if (!oldest.done) cache.delete(oldest.value);
		}
		cache.set(cacheKey, {
			jwks,
			expiresAt: now + cacheTtl,
			nextForceRefreshAllowedAt: now + EMA_JWKS_FORCE_REFRESH_COOLDOWN_SECONDS
		});
		return ok(jwks);
	} };
}
/**
* Fetches and size-checks a JWKS. A normal fetch lets Cloudflare's HTTP cache answer. A refresh,
* which looks for keys the cached set lacks, must not: the cache could hand back the same old
* set until it expires.
*/
async function downloadJwks(jwksUri, opts) {
	const abortController = new AbortController();
	const timeoutId = setTimeout(() => abortController.abort(), EMA_JWKS_FETCH_TIMEOUT_MS);
	const init = {
		headers: {
			Accept: "application/json",
			"User-Agent": OUTBOUND_USER_AGENT
		},
		signal: abortController.signal,
		...opts.refuseRedirects ? { redirect: "manual" } : {}
	};
	try {
		let response;
		if (opts.bypassHttpCache) try {
			response = await fetch(jwksUri, {
				...init,
				cache: "no-store"
			});
		} catch (error) {
			if (!(error instanceof Error) || !/\bcache\b/i.test(error.message)) throw error;
			response = await fetch(jwksUri, init);
		}
		else response = await fetch(jwksUri, {
			...init,
			cf: { cacheEverything: true }
		});
		if (opts.refuseRedirects && isRedirectResponse(response)) {
			await response.body?.cancel().catch(() => void 0);
			return err({
				reason: "jwks_fetch_failed",
				status: response.status
			});
		}
		if (!response.ok) return err({
			reason: "jwks_fetch_failed",
			status: response.status
		});
		const contentLength = response.headers.get("content-length");
		if (contentLength && parseInt(contentLength, 10) > opts.maxSizeBytes) return err({
			reason: "jwks_fetch_failed",
			status: response.status
		});
		const rawJwks = await readJsonWithSizeLimit$1(response, opts.maxSizeBytes);
		if (!rawJwks.ok) return err({ reason: "jwks_fetch_failed" });
		if (!Array.isArray(rawJwks.value.keys)) return err({ reason: "jwks_fetch_failed" });
		return ok({ keys: rawJwks.value.keys });
	} catch {
		return err({ reason: "jwks_fetch_failed" });
	} finally {
		clearTimeout(timeoutId);
	}
}
/**
* Streaming JSON reader that rejects responses exceeding `maxBytes`.
* Bounds memory consumption before we attempt to JSON-parse the body.
*/
async function readJsonWithSizeLimit$1(response, maxBytes) {
	if (!response.body) return { ok: false };
	const reader = response.body.getReader();
	const chunks = [];
	let total = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.byteLength;
			if (total > maxBytes) {
				reader.cancel();
				return { ok: false };
			}
			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}
	const merged = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.byteLength;
	}
	try {
		const parsed = JSON.parse(new TextDecoder().decode(merged));
		if (typeof parsed !== "object" || parsed === null) return { ok: false };
		return {
			ok: true,
			value: parsed
		};
	} catch {
		return { ok: false };
	}
}

//#endregion
//#region src/ema/parser.ts
/**
* Pure JWT parsing for ID-JAG assertions.
*
* Splits a compact JWS (`<base64url-header>.<base64url-payload>.<base64url-signature>`)
* into its three parts, decodes header and payload as JSON, and exposes the
* raw signing input + signature bytes for downstream signature verification.
*
* No I/O. No `this`. Returns `Result<ParsedIdJag, EmaValidationError>`.
*/
/**
* Parse a compact JWS assertion.
*
* @param assertion The raw assertion string from the token request body.
* @param maxBytes Reject assertions whose length exceeds this many bytes.
*   Guards against memory exhaustion before any JSON parsing happens.
*/
function parseIdJag(assertion, maxBytes) {
	if (typeof assertion !== "string" || assertion.length === 0) return err({ reason: "assertion_missing" });
	if (assertion.length > maxBytes) return err({
		reason: "assertion_too_large",
		size: assertion.length,
		max: maxBytes
	});
	const parts = assertion.split(".");
	if (parts.length !== 3 || parts.some((part) => part.length === 0)) return err({ reason: "assertion_malformed" });
	const [encodedHeader, encodedClaims, encodedSignature] = parts;
	let header;
	let rawClaims;
	let signature;
	try {
		header = parseJwtJsonPart(encodedHeader);
		rawClaims = parseJwtJsonPart(encodedClaims);
		signature = base64UrlToBytes(encodedSignature);
	} catch {
		return err({ reason: "assertion_malformed" });
	}
	const signingInput = new TextEncoder().encode(`${encodedHeader}.${encodedClaims}`);
	return ok({
		header,
		rawClaims,
		signingInput,
		signature
	});
}
/**
* Decodes a base64url-encoded string to bytes.
*/
function base64UrlToBytes(base64Url) {
	const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
	const padded = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, "=");
	const binaryString = atob(padded);
	const bytes = new Uint8Array(binaryString.length);
	for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
	return bytes;
}
/**
* Parses a base64url-encoded JWT JSON part into an object.
*/
function parseJwtJsonPart(encoded) {
	try {
		const json = new TextDecoder().decode(base64UrlToBytes(encoded));
		const parsed = JSON.parse(json);
		if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("JWT part must be an object");
		return parsed;
	} catch {
		throw new Error("Malformed JWT part");
	}
}

//#endregion
//#region src/ema/signature.ts
/**
* JWK selection and ID-JAG signature verification.
*
* `selectJwk` is a pure picker; `verifyIdJagSignature` is the I/O-bearing
* WebCrypto call. Both operate over an already-fetched JWKS.
*/
function isMlDsaAlg(alg) {
	return EMA_ML_DSA_JWT_ALGORITHMS.includes(alg);
}
/**
* Pick a signing key from a JWKS that matches the assertion header.
*
* Filters by:
*   - `kid` (if the assertion header carries one)
*   - JWK `use === 'sig'` (when present)
*   - JWK `key_ops` containing `verify` (when present)
*   - JWK `alg` matching (when present; required for ML-DSA)
*   - `kty` and, for EC, `crv` compatible with the requested `alg`
*
* If the assertion has a `kid`, the first matching key wins. Without a `kid`,
* we only return a key if exactly one candidate matches — otherwise the
* selection is ambiguous and we reject (caller may then force-refresh JWKS).
*/
function selectJwk(jwks, alg, kid) {
	const matching = (jwks.keys ?? []).filter((key) => {
		if (kid && key.kid !== kid) return false;
		if (key.alg && key.alg !== alg) return false;
		if (key.use && key.use !== "sig") return false;
		if (Array.isArray(key.key_ops) && !key.key_ops.includes("verify")) return false;
		return isKeyTypeCompatible(key, alg);
	});
	if (kid) {
		const picked = matching[0];
		if (!picked) return err({
			reason: "no_matching_key",
			kid
		});
		return ok(picked);
	}
	if (matching.length !== 1) return err({ reason: "no_matching_key" });
	return ok(matching[0]);
}
function isKeyTypeCompatible(key, alg) {
	switch (alg) {
		case "RS256":
		case "RS384":
		case "RS512":
		case "PS256": return key.kty === "RSA";
		case "ES256": return key.kty === "EC" && key.crv === "P-256";
		case "ES384": return key.kty === "EC" && key.crv === "P-384";
		case "ML-DSA-44":
		case "ML-DSA-65":
		case "ML-DSA-87": return key.kty === "AKP" && key.alg === alg && typeof key.pub === "string" && key.pub.length > 0 && key.priv === void 0;
	}
}
/**
* Whether this runtime can verify `alg`. The classical algorithms are always available. ML-DSA
* needs `SubtleCrypto.supports()` to report it, which on Workers takes the
* `webcrypto_modern_algorithms` compatibility flag.
*/
function isJwtAlgorithmAvailable(alg) {
	if (!isMlDsaAlg(alg)) return true;
	const subtleCrypto = globalThis.SubtleCrypto;
	if (typeof subtleCrypto?.supports !== "function") return false;
	try {
		return subtleCrypto.supports("verify", alg) === true;
	} catch {
		return false;
	}
}
/**
* Verify an ID-JAG's compact-JWS signature using WebCrypto.
*
* Returns `false` on any WebCrypto-level failure (import or verify).
* The caller is responsible for mapping `false` to the appropriate
* `EmaValidationError`.
*/
async function verifyIdJagSignature(input) {
	try {
		const { importAlgorithm, verifyAlgorithm } = getJwtCryptoAlgorithms(input.alg);
		const key = await crypto.subtle.importKey("jwk", input.jwk, importAlgorithm, false, ["verify"]);
		return await crypto.subtle.verify(verifyAlgorithm, key, input.signature, input.signingInput);
	} catch {
		return false;
	}
}
/**
* Gets WebCrypto import and verify parameters for supported JOSE algorithms.
*/
function getJwtCryptoAlgorithms(alg) {
	switch (alg) {
		case "RS256":
		case "RS384":
		case "RS512": {
			const algorithm = {
				name: "RSASSA-PKCS1-v1_5",
				hash: `SHA-${alg.slice(2)}`
			};
			return {
				importAlgorithm: algorithm,
				verifyAlgorithm: algorithm
			};
		}
		case "PS256": return {
			importAlgorithm: {
				name: "RSA-PSS",
				hash: "SHA-256"
			},
			verifyAlgorithm: {
				name: "RSA-PSS",
				saltLength: 32
			}
		};
		case "ES256": return {
			importAlgorithm: {
				name: "ECDSA",
				namedCurve: "P-256"
			},
			verifyAlgorithm: {
				name: "ECDSA",
				hash: "SHA-256"
			}
		};
		case "ES384": return {
			importAlgorithm: {
				name: "ECDSA",
				namedCurve: "P-384"
			},
			verifyAlgorithm: {
				name: "ECDSA",
				hash: "SHA-384"
			}
		};
		case "ML-DSA-44":
		case "ML-DSA-65":
		case "ML-DSA-87": return {
			importAlgorithm: { name: alg },
			verifyAlgorithm: { name: alg }
		};
	}
}

//#endregion
//#region src/client-assertion.ts
/** RFC 7523 §2.2 `client_assertion_type` for a JWT client assertion. */
const JWT_BEARER_CLIENT_ASSERTION_TYPE = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";
/** JWS algorithms accepted on a client assertion. */
const CLIENT_ASSERTION_ALGORITHMS = ["RS256", "ES256"];
/** Largest compact JWS accepted as a client assertion. */
const CLIENT_ASSERTION_MAX_BYTES = 16 * 1024;
/** Allowed clock skew on `exp`, `nbf`, and `iat`. */
const CLIENT_ASSERTION_CLOCK_SKEW_SECONDS = 60;
/**
* Longest remaining lifetime accepted on an assertion. A client assertion is minted per request,
* and the bound caps how long its replay marker stays in KV.
*/
const CLIENT_ASSERTION_MAX_LIFETIME_SECONDS = 3600;
/** Most client JWKS kept in the per-isolate cache; their URLs come from client metadata. */
const CLIENT_JWKS_CACHE_MAX_ENTRIES = 256;
/** Largest client JWKS accepted. Client assertions don't use ML-DSA, whose larger keys raise the EMA cap. */
const CLIENT_JWKS_MAX_SIZE_BYTES = 64 * 1024;
/** KV prefix for client assertion replay markers. Stable across versions. */
const CLIENT_ASSERTION_JTI_KV_PREFIX = "client-assertion-jti:";
/** draft-ietf-oauth-rfc7523bis explicit type. A typed assertion must use the issuer as its sole audience. */
const CLIENT_AUTHENTICATION_JWT_TYPES = new Set(["client-authentication+jwt", "application/client-authentication+jwt"]);
/** Whether a public JWK could verify an assertion signed with `alg`, by key type and curve. */
function isKeyUsableForAlgorithm(key, alg) {
	if (key.use !== void 0 && key.use !== "sig") return false;
	if (key.alg !== void 0 && key.alg !== alg) return false;
	if (Array.isArray(key.key_ops) && !key.key_ops.includes("verify")) return false;
	return alg === "RS256" ? key.kty === "RSA" : key.kty === "EC" && key.crv === "P-256";
}
/**
* Reads the unverified `iss` of a client assertion, so a request that omits `client_id` can still
* locate the client. The assertion is verified against that client's keys before it is trusted.
*/
function readClientAssertionIssuer(assertion) {
	if (typeof assertion !== "string") return void 0;
	const parsed = parseIdJag(assertion, CLIENT_ASSERTION_MAX_BYTES);
	if (!parsed.ok) return void 0;
	const iss = parsed.value.rawClaims.iss;
	return typeof iss === "string" && iss.length > 0 ? iss : void 0;
}
/** Creates a verifier with its own JWKS cache and replay store. */
function createClientAssertionVerifier() {
	const jwksProvider = createDefaultJwksProvider({
		maxEntries: CLIENT_JWKS_CACHE_MAX_ENTRIES,
		refuseRedirects: true,
		maxSizeBytes: CLIENT_JWKS_MAX_SIZE_BYTES
	});
	const jtiStore = createKvJtiStore(CLIENT_ASSERTION_JTI_KV_PREFIX);
	return { async verify(input) {
		if (typeof input.assertion !== "string") return err({ reason: "assertion_missing" });
		const parsed = parseIdJag(input.assertion, CLIENT_ASSERTION_MAX_BYTES);
		if (!parsed.ok) return parsed;
		const header = validateHeader(parsed.value.header, input.keys.algorithms);
		if (!header.ok) return header;
		const now = Math.floor(Date.now() / 1e3);
		const claims = validateClaims(parsed.value.rawClaims, input, header.value.typed, now);
		if (!claims.ok) return claims;
		const verified = await verifySignature({
			parsed: parsed.value,
			alg: header.value.alg,
			kid: header.value.kid,
			keys: input.keys,
			jwksProvider,
			now
		});
		if (!verified.ok) return verified;
		return jtiStore.markUsed({
			issuer: input.clientId,
			jti: claims.value.jti,
			exp: claims.value.exp + CLIENT_ASSERTION_CLOCK_SKEW_SECONDS,
			now: Math.floor(Date.now() / 1e3),
			env: input.env
		});
	} };
}
function validateHeader(header, algorithms) {
	if (header.crit !== void 0 || header.b64 !== void 0) return err({ reason: "assertion_malformed" });
	const alg = header.alg;
	if (typeof alg !== "string" || !algorithms.includes(alg)) return err({
		reason: "invalid_alg",
		got: alg
	});
	const typ = header.typ;
	let typed = false;
	if (typ !== void 0) {
		const normalized = typeof typ === "string" ? typ.toLowerCase() : "";
		typed = CLIENT_AUTHENTICATION_JWT_TYPES.has(normalized);
		if (!typed && normalized !== "jwt") return err({
			reason: "invalid_typ",
			got: typ
		});
	}
	const kid = header.kid;
	if (kid !== void 0 && (typeof kid !== "string" || kid.length === 0)) return err({ reason: "assertion_malformed" });
	return ok({
		alg,
		kid,
		typed
	});
}
function validateClaims(claims, input, typed, now) {
	if (claims.iss !== input.clientId) return err({
		reason: "client_id_mismatch",
		expected: input.clientId,
		got: String(claims.iss)
	});
	if (claims.sub !== input.clientId) return err({
		reason: "client_id_mismatch",
		expected: input.clientId,
		got: String(claims.sub)
	});
	const aud = claims.aud;
	if (!(typed ? aud === input.issuer : aud === input.issuer || aud === input.tokenEndpoint || Array.isArray(aud) && aud.every((value) => typeof value === "string") && (aud.includes(input.issuer) || aud.includes(input.tokenEndpoint)))) return err({
		reason: "aud_mismatch",
		expected: input.issuer,
		got: Array.isArray(aud) ? aud.map(String) : String(aud)
	});
	const exp = claims.exp;
	if (typeof exp !== "number" || !Number.isInteger(exp)) return err({
		reason: "invalid_claim",
		claim: "exp"
	});
	if (exp + CLIENT_ASSERTION_CLOCK_SKEW_SECONDS <= now) return err({
		reason: "expired",
		exp,
		now
	});
	if (exp - now > CLIENT_ASSERTION_MAX_LIFETIME_SECONDS) return err({
		reason: "lifetime_too_long",
		lifetime: exp - now,
		max: CLIENT_ASSERTION_MAX_LIFETIME_SECONDS
	});
	const nbf = claims.nbf;
	if (nbf !== void 0) {
		if (typeof nbf !== "number" || !Number.isInteger(nbf)) return err({
			reason: "invalid_claim",
			claim: "nbf"
		});
		if (nbf > now + CLIENT_ASSERTION_CLOCK_SKEW_SECONDS) return err({
			reason: "nbf_in_future",
			nbf,
			now,
			skew: CLIENT_ASSERTION_CLOCK_SKEW_SECONDS
		});
	}
	const iat = claims.iat;
	if (iat !== void 0) {
		if (typeof iat !== "number" || !Number.isInteger(iat)) return err({
			reason: "invalid_claim",
			claim: "iat"
		});
		if (iat > now + CLIENT_ASSERTION_CLOCK_SKEW_SECONDS) return err({
			reason: "iat_in_future",
			iat,
			now,
			skew: CLIENT_ASSERTION_CLOCK_SKEW_SECONDS
		});
	}
	const jti = claims.jti;
	if (typeof jti !== "string" || jti.length === 0) return err({
		reason: "invalid_claim",
		claim: "jti"
	});
	return ok({
		jti,
		exp
	});
}
async function verifySignature(args) {
	const { keys, alg, kid, parsed } = args;
	const verifyWith = async (jwks) => {
		const jwk = selectJwk(jwks, alg, kid);
		if (!jwk.ok) return jwk;
		return await verifyIdJagSignature({
			alg,
			jwk: jwk.value,
			signingInput: parsed.signingInput,
			signature: parsed.signature
		}) ? ok(void 0) : err({ reason: "signature_failed" });
	};
	if (keys.jwks) return verifyWith(keys.jwks);
	if (!keys.jwksUri) return err({ reason: "no_matching_key" });
	const source = {
		issuer: keys.jwksUri,
		jwksUri: keys.jwksUri
	};
	const initial = await args.jwksProvider.fetch(source, {
		forceRefresh: false,
		now: args.now
	});
	if (!initial.ok) return initial;
	const result = await verifyWith(initial.value);
	if (result.ok) return result;
	const refreshed = await args.jwksProvider.fetch(source, {
		forceRefresh: true,
		now: args.now
	});
	if (!refreshed.ok) return refreshed;
	return verifyWith(refreshed.value);
}

//#endregion
//#region src/oauth-resource.ts
/**
* Loopback hosts where a plain `http` scheme is accepted for local development.
* Matches RFC 8252 §7.3 loopback handling: 127.0.0.0/8, ::1, and `localhost`.
*/
function isLoopbackHostname(hostname) {
	const host = hostname.toLowerCase();
	if (host === "localhost" || host === "::1" || host === "[::1]") return true;
	const ipv4 = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
	return ipv4 !== null && ipv4.slice(1).every((octet) => Number(octet) <= 255);
}
/**
* Whether a canonical resource, issuer, or endpoint URL uses an accepted
* scheme: `https`, or `http` on a loopback host so `wrangler dev` works on
* http://localhost. Workers are always served over `https`, so there is no
* deployment in which cleartext OAuth traffic to a remote host is correct,
* and no option exists to allow it.
*/
function hasAcceptedCanonicalScheme(url) {
	return url.protocol === "https:" || url.protocol === "http:" && isLoopbackHostname(url.hostname);
}
/** Validate an RFC 3986-safe HTTP(S) resource identifier for RFC 8707. */
function validateResourceUri(uri) {
	if (!uri || typeof uri !== "string") return false;
	if (!/^[\x21-\x7e]+$/.test(uri) || /["\\#]/.test(uri) || !/^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#]+(?:\/[^?#]*)?(?:\?[^#]*)?$/.test(uri) || /%(?![0-9A-Fa-f]{2})/.test(uri) || !/^[A-Za-z0-9:/?@!$&'()*+,;=._~%\[\]-]+$/.test(uri)) return false;
	try {
		const parsed = new URL(uri);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}
/**
* Whether a requested resource identifies a granted or configured resource.
* Only ASCII case in the URI scheme and host is ignored, and an empty path is
* equivalent to `/` (RFC 3986 §6.2.3), so a client that round-trips
* `https://example.com` through a URL parser as `https://example.com/` still
* names it. Port, path, query, a trailing slash after a path segment, user
* information, and every other byte remain significant.
*/
function resourceMatches(requested, granted) {
	const foldedRequested = foldResourceSchemeAndHost(requested);
	const foldedGranted = foldResourceSchemeAndHost(granted);
	if (foldedRequested === void 0 || foldedGranted === void 0) return false;
	return normalizeEmptyPath(foldedRequested) === normalizeEmptyPath(foldedGranted);
}
/**
* Fold only the URI components whose comparison is ASCII case-insensitive: the
* scheme and the host. A configured identifier is canonical when folding it is
* the identity.
*/
function foldResourceSchemeAndHost(resource) {
	const schemeSeparator = resource.indexOf("://");
	if (schemeSeparator <= 0) return void 0;
	const authorityStart = schemeSeparator + 3;
	const authorityEndOffset = resource.slice(authorityStart).search(/[/?#]/);
	const authorityEnd = authorityEndOffset === -1 ? resource.length : authorityStart + authorityEndOffset;
	const authority = resource.slice(authorityStart, authorityEnd);
	const hostStart = authority.lastIndexOf("@") + 1;
	let hostEnd;
	if (authority[hostStart] === "[") {
		const closingBracket = authority.indexOf("]", hostStart + 1);
		if (closingBracket === -1) return void 0;
		hostEnd = closingBracket + 1;
	} else {
		const portSeparator = authority.indexOf(":", hostStart);
		hostEnd = portSeparator === -1 ? authority.length : portSeparator;
	}
	const asciiLower = (value) => value.replace(/[A-Z]/g, (character) => character.toLowerCase());
	return asciiLower(resource.slice(0, schemeSeparator)) + "://" + authority.slice(0, hostStart) + asciiLower(authority.slice(hostStart, hostEnd)) + authority.slice(hostEnd) + resource.slice(authorityEnd);
}
/** RFC 3986 §6.2.3: for http and https an empty path is equivalent to "/". */
function normalizeEmptyPath(resource) {
	const authorityStart = resource.indexOf("://") + 3;
	const pathOffset = resource.slice(authorityStart).search(/[/?#]/);
	if (pathOffset === -1) return `${resource}/`;
	const pathStart = authorityStart + pathOffset;
	return resource[pathStart] === "/" ? resource : `${resource.slice(0, pathStart)}/${resource.slice(pathStart)}`;
}
/**
* Whether a request carries every query parameter of a canonical resource. A
* query-bearing resource identifier names a more specific resource: a request
* may add parameters of its own but must preserve the resource's.
*/
function requestCarriesResourceQuery(requestUrl, resourceUrl) {
	for (const [name, value] of resourceUrl.searchParams) if (!requestUrl.searchParams.getAll(name).includes(value)) return false;
	return true;
}
/**
* The configured resource a client-supplied resource indicator names when it is
* not an exact match: one with the same origin and path whose query parameters
* the indicator carries, as a request URL the resource covers would. With
* several such resources, the one with the most query parameters wins and a tie
* names none. A value without a query never matches here.
*/
function findCoveringResource(requested, configured) {
	let url;
	try {
		url = new URL(requested);
	} catch {
		return;
	}
	if (url.search === "") return void 0;
	const covering = configured.map((resource) => ({
		resource,
		url: new URL(resource)
	})).filter((candidate) => candidate.url.origin === url.origin && (candidate.url.pathname || "/") === (url.pathname || "/") && requestCarriesResourceQuery(url, candidate.url)).map(({ resource, url: url$1 }) => ({
		resource,
		specificity: [...url$1.searchParams].length
	})).sort((a, b) => b.specificity - a.specificity);
	if (covering.length === 0) return void 0;
	if (covering.length > 1 && covering[0].specificity === covering[1].specificity) return void 0;
	return covering[0].resource;
}

//#endregion
//#region src/oauth-client-metadata.ts
const CIMD_MAX_SIZE_BYTES = 5 * 1024;
const CIMD_FETCH_TIMEOUT_MS = 1e4;
const CIMD_CACHE_NAME = "workers-oauth-provider:cimd:v2";
const CIMD_CACHE_MAX_TTL_SECONDS = 10080 * 60;
/**
* KV key prefix for the last validated copy of each metadata document. v2: a copy under `cimd:`
* could hold a document fetched through a redirect, and an attacker who controls whether that URL
* redirects could make it fail instead and so be served the copy. Old keys expire on their own TTL.
*/
const CIMD_LAST_GOOD_KEY_PREFIX = "cimd:v2:";
/** How long a last-good copy outlives the last successful fetch that wrote it. */
const CIMD_LAST_GOOD_TTL_SECONDS = 1440 * 60;
/** An unchanged document is rewritten at most this often, to stay under KV's per-key write limit. */
const CIMD_LAST_GOOD_REWRITE_SECONDS = 3600;
/** How long a data center serves a last-good copy from the Cache API before trying the origin again. */
const CIMD_LAST_GOOD_CACHE_SECONDS = 60;
function requireJsonObject(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Client metadata must be a JSON object");
	return value;
}
function optionalString(value, fieldName) {
	if (value === void 0) return void 0;
	if (typeof value !== "string") throw new Error(`Invalid ${fieldName}: expected string, got ${typeof value}`);
	return value;
}
function optionalStringArray(value, fieldName) {
	if (value === void 0) return void 0;
	if (!Array.isArray(value)) throw new Error(`Invalid ${fieldName}: expected array, got ${typeof value}`);
	if (!value.every((item) => typeof item === "string")) throw new Error(`Invalid ${fieldName}: array must contain only strings`);
	return [...value];
}
function optionalHttpUri(value, fieldName) {
	const uri = optionalString(value, fieldName);
	if (uri === void 0) return void 0;
	let parsed;
	try {
		parsed = new URL(uri);
	} catch {
		throw new Error(`Invalid ${fieldName}: must be an absolute http: or https: URL`);
	}
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error(`Invalid ${fieldName}: must be an absolute http: or https: URL`);
	return uri;
}
const I18N_FIELDS = {
	client_name: "string",
	client_uri: "uri",
	logo_uri: "uri",
	tos_uri: "uri",
	policy_uri: "uri"
};
function extractI18nFields(raw) {
	const result = {};
	for (const key of Object.keys(raw)) {
		const hashIndex = key.indexOf("#");
		if (hashIndex <= 0 || hashIndex === key.length - 1) continue;
		const kind = I18N_FIELDS[key.slice(0, hashIndex)];
		if (!kind) continue;
		const value = kind === "uri" ? optionalHttpUri(raw[key], key) : optionalString(raw[key], key);
		if (value !== void 0) result[key] = value;
	}
	return Object.keys(result).length > 0 ? result : void 0;
}
function validateChoiceConsistency(preferredName, preferredValue, choicesName, choices) {
	if (preferredValue !== void 0 && choices !== void 0 && !choices.includes(preferredValue)) throw new Error(`${preferredName} must be included in ${choicesName}`);
}
function parseOAuthClientMetadata(raw) {
	const tokenEndpointAuthMethod = optionalString(raw.token_endpoint_auth_method, "token_endpoint_auth_method");
	const tokenEndpointAuthMethodsSupported = optionalStringArray(raw.token_endpoint_auth_methods_supported, "token_endpoint_auth_methods_supported");
	const tokenEndpointAuthSigningAlg = optionalString(raw.token_endpoint_auth_signing_alg, "token_endpoint_auth_signing_alg");
	const tokenEndpointAuthSigningAlgValuesSupported = optionalStringArray(raw.token_endpoint_auth_signing_alg_values_supported, "token_endpoint_auth_signing_alg_values_supported");
	validateChoiceConsistency("token_endpoint_auth_method", tokenEndpointAuthMethod, "token_endpoint_auth_methods_supported", tokenEndpointAuthMethodsSupported);
	validateChoiceConsistency("token_endpoint_auth_signing_alg", tokenEndpointAuthSigningAlg, "token_endpoint_auth_signing_alg_values_supported", tokenEndpointAuthSigningAlgValuesSupported);
	return {
		clientId: optionalString(raw.client_id, "client_id"),
		redirectUris: optionalStringArray(raw.redirect_uris, "redirect_uris"),
		clientName: optionalString(raw.client_name, "client_name"),
		clientUri: optionalHttpUri(raw.client_uri, "client_uri"),
		logoUri: optionalHttpUri(raw.logo_uri, "logo_uri"),
		policyUri: optionalHttpUri(raw.policy_uri, "policy_uri"),
		tosUri: optionalHttpUri(raw.tos_uri, "tos_uri"),
		jwksUri: optionalHttpUri(raw.jwks_uri, "jwks_uri"),
		i18n: extractI18nFields(raw),
		contacts: optionalStringArray(raw.contacts, "contacts"),
		grantTypes: optionalStringArray(raw.grant_types, "grant_types"),
		responseTypes: optionalStringArray(raw.response_types, "response_types"),
		tokenEndpointAuthMethod,
		tokenEndpointAuthMethodsSupported,
		tokenEndpointAuthSigningAlg,
		tokenEndpointAuthSigningAlgValuesSupported
	};
}
function pickDisplayMetadata(metadata) {
	const { clientName, clientUri, logoUri, policyUri, tosUri, jwksUri, i18n, contacts } = metadata;
	return {
		clientName,
		clientUri,
		logoUri,
		policyUri,
		tosUri,
		jwksUri,
		i18n,
		contacts
	};
}
/**
* The checks every listed redirect URI passes, whatever the policy: no control characters, a
* scheme, and not a dangerous one (`javascript:`, `data:` and the like). A Client ID Metadata
* Document is held to these alone; the URI a request uses is then held to {@link validateRedirectUri}.
* @throws Error when the redirect URI is not safe to store
*/
function validateRedirectUriSafety(redirectUri) {
	const dangerousSchemes = [
		"javascript:",
		"data:",
		"vbscript:",
		"file:",
		"mailto:",
		"blob:"
	];
	const normalized = redirectUri.trim();
	for (let i = 0; i < normalized.length; i++) {
		const code = normalized.charCodeAt(i);
		if (code >= 0 && code <= 31 || code >= 127 && code <= 159) throw new Error("Invalid redirect URI");
	}
	const colonIndex = normalized.indexOf(":");
	if (colonIndex === -1) throw new Error("Invalid redirect URI");
	const scheme = normalized.slice(0, colonIndex + 1).toLowerCase();
	if (dangerousSchemes.includes(scheme)) throw new Error("Invalid redirect URI");
}
/**
* The checks every redirect URI a client registers passes, whether or not this server would send a
* code to it: the {@link validateRedirectUriSafety} checks, a parseable URI, and no fragment (not
* even an empty `#`) or userinfo.
* @throws Error when the redirect URI can't be registered at all
*/
function validateListedRedirectUri(redirectUri) {
	validateRedirectUriSafety(redirectUri);
	const normalized = redirectUri.trim();
	let url;
	try {
		url = new URL(normalized);
	} catch {
		throw new Error("Invalid redirect URI");
	}
	if (normalized.includes("#") || url.username || url.password) throw new Error("Invalid redirect URI");
	return url;
}
/**
* Validates a redirect URI against the MCP / OAuth 2.1 redirect policy: `https`, or `http` on a
* loopback host (`localhost`, `127.0.0.0/8`, `::1`), with no userinfo and no fragment (not even an
* empty `#`). RFC 8252 private-use schemes are accepted only when the server enables
* `allowPrivateUseRedirectUris`; remote `http` never is. The {@link validateRedirectUriSafety}
* checks always apply.
* @throws Error describing why the redirect URI is not acceptable
*/
function validateRedirectUri(redirectUri, server) {
	const url = validateListedRedirectUri(redirectUri);
	if (url.protocol === "https:") return;
	if (url.protocol === "http:") {
		if (isLoopbackHostname(url.hostname)) return;
		throw new Error("Redirect URI must use https, or http on a loopback host");
	}
	if (!server.allowPrivateUseRedirectUris) throw new Error("Redirect URI must use https, or http on a loopback host");
}
/**
* Validates the redirect URIs a client registers (dynamic registration, `createClient()`,
* `updateClient()`). A client may list callbacks for surfaces this server won't send codes to:
* Cursor lists `cursor://anysphere.cursor-mcp/oauth/callback` next to its https and loopback
* callbacks. So each URI is held to {@link validateListedRedirectUri}, and at least one must satisfy
* {@link validateRedirectUri} so the client can sign in. The URI a request uses is held to the full
* policy by `parseAuthRequest()` and `completeAuthorization()`.
* @throws Error when a URI can't be registered, or none of them could ever receive a code
*/
function validateRegisteredRedirectUris(redirectUris, server) {
	if (!redirectUris || redirectUris.length === 0) throw new Error("redirect_uris is required and must not be empty");
	for (const redirectUri of redirectUris) validateListedRedirectUri(redirectUri);
	let firstRefusal;
	for (const redirectUri of redirectUris) try {
		validateRedirectUri(redirectUri, server);
		return redirectUris;
	} catch (error) {
		firstRefusal ??= error;
	}
	throw firstRefusal instanceof Error ? firstRefusal : /* @__PURE__ */ new Error("Invalid redirect URI");
}
function requireValidRedirectUris(redirectUris, validate) {
	if (!redirectUris || redirectUris.length === 0) throw new Error("redirect_uris is required and must not be empty");
	for (const redirectUri of redirectUris) validate(redirectUri);
	return redirectUris;
}
/**
* Resolves a Dynamic Client Registration request into the complete metadata
* shape that can be stored, applying RFC 7591 defaults and server capability
* validation exactly once.
*/
function resolveDynamicClientRegistrationMetadata(raw, server) {
	const metadata = parseOAuthClientMetadata(raw);
	const capabilities = negotiateDynamicClientRegistrationCapabilities(server, {
		tokenEndpointAuthMethod: metadata.tokenEndpointAuthMethod,
		tokenEndpointAuthMethodsSupported: metadata.tokenEndpointAuthMethodsSupported,
		grantTypes: metadata.grantTypes ?? ["authorization_code"],
		responseTypes: metadata.responseTypes ?? ["code"]
	});
	return {
		...pickDisplayMetadata(metadata),
		redirectUris: validateRegisteredRedirectUris(metadata.redirectUris, server),
		...capabilities,
		authMethodExplicit: metadata.tokenEndpointAuthMethod !== void 0 || metadata.tokenEndpointAuthMethodsSupported !== void 0
	};
}
/**
* Path component of the raw client ID string. Deliberately not
* `new URL().pathname`: WHATWG parsing collapses the `.` and `..` segments
* that CIMD §3 requires rejecting, and normalizes `\` and scheme-relative
* forms this validation must see verbatim.
*/
function rawPath(clientId) {
	const schemeEnd = clientId.indexOf("://");
	if (schemeEnd === -1) return "";
	const authorityStart = schemeEnd + 3;
	const authorityEndOffset = clientId.slice(authorityStart).search(/[/?#]/);
	if (authorityEndOffset === -1) return "";
	const pathStart = authorityStart + authorityEndOffset;
	if (clientId[pathStart] !== "/") return "";
	const pathEndOffset = clientId.slice(pathStart).search(/[?#]/);
	return pathEndOffset === -1 ? clientId.slice(pathStart) : clientId.slice(pathStart, pathStart + pathEndOffset);
}
function validateClientIdentifierUrl(clientId) {
	if (clientId !== clientId.trim() || /[\x00-\x20\x7f-\x9f\\]/.test(clientId)) throw new Error("Client Identifier URL contains invalid whitespace or characters");
	if (!/^https:\/\//i.test(clientId)) throw new Error("Client Identifier URL must use an absolute HTTPS URL");
	let parsed;
	try {
		parsed = new URL(clientId);
	} catch {
		throw new Error("Client Identifier URL must be a valid HTTPS URL");
	}
	if (parsed.protocol !== "https:") throw new Error("Client Identifier URL must use HTTPS");
	if (parsed.username || parsed.password) throw new Error("Client Identifier URL must not contain userinfo");
	if (parsed.hash) throw new Error("Client Identifier URL must not contain a fragment");
	const path = rawPath(clientId);
	if (!path) throw new Error("Client Identifier URL must contain a path component");
	for (const segment of path.split("/")) {
		let decodedSegment;
		try {
			decodedSegment = decodeURIComponent(segment);
		} catch {
			throw new Error("Client Identifier URL contains invalid percent encoding");
		}
		if (decodedSegment === "." || decodedSegment === "..") throw new Error("Client Identifier URL must not contain dot path segments");
	}
}
/** Returns whether a client ID has the URL shape this package resolves through CIMD. */
function isClientIdMetadataDocumentUrl(clientId) {
	try {
		return new URL(clientId).protocol === "https:" && rawPath(clientId) !== "";
	} catch {
		return false;
	}
}
const PRIVATE_JWK_MEMBERS = new Set([
	"d",
	"p",
	"q",
	"dp",
	"dq",
	"qi",
	"oth",
	"k"
]);
/** Parses an inline `jwks`, refusing private or symmetric key material, which a public document must never carry. */
function parsePublicJwks(value) {
	if (value === void 0) return void 0;
	const jwks = requireJsonObject(value);
	if (!Array.isArray(jwks.keys)) throw new Error("Invalid jwks: keys must be an array");
	return { keys: jwks.keys.map((value$1) => {
		const key = requireJsonObject(value$1);
		if (Object.keys(key).some((member) => PRIVATE_JWK_MEMBERS.has(member))) throw new Error("CIMD documents must not contain private key material");
		return key;
	}) };
}
/**
* The keys and algorithms a document offering `private_key_jwt` supplies, or why they can't be used.
* An unusable offer only matters when `private_key_jwt` is the document's sole method.
*/
function resolvePrivateKeyJwtKeys(metadata, jwks) {
	const { jwksUri } = metadata;
	if (jwks && jwksUri) return { problem: "jwks and jwks_uri must not both be present" };
	if (!jwks && !jwksUri) return { problem: "private_key_jwt requires jwks or jwks_uri" };
	if (jwks && (jwks.keys ?? []).length === 0) return { problem: "private_key_jwt jwks must contain a key" };
	if (jwksUri) {
		const url = new URL(jwksUri);
		if (url.protocol !== "https:" || url.username || url.password || url.hash) return { problem: "private_key_jwt jwks_uri must be an https: URL without userinfo or a fragment" };
	}
	const signingAlgorithms = CLIENT_ASSERTION_ALGORITHMS.filter((alg) => (metadata.tokenEndpointAuthSigningAlg === void 0 || metadata.tokenEndpointAuthSigningAlg === alg) && (metadata.tokenEndpointAuthSigningAlgValuesSupported === void 0 || metadata.tokenEndpointAuthSigningAlgValuesSupported.includes(alg)));
	if (signingAlgorithms.length === 0) return { problem: `private_key_jwt requires a token_endpoint_auth_signing_alg of ${CLIENT_ASSERTION_ALGORITHMS.join(" or ")}` };
	const algorithms = jwks ? signingAlgorithms.filter((alg) => (jwks.keys ?? []).some((key) => isKeyUsableForAlgorithm(key, alg))) : signingAlgorithms;
	if (algorithms.length === 0) return { problem: `private_key_jwt jwks has no key for ${signingAlgorithms.join(" or ")}` };
	return { keys: jwks ? {
		jwks,
		algorithms
	} : {
		jwksUri,
		algorithms
	} };
}
function resolveClientIdMetadataDocument(metadataUrl, value, server) {
	const raw = requireJsonObject(value);
	const metadata = parseOAuthClientMetadata(raw);
	if (metadata.clientId !== metadataUrl) throw new Error(`client_id "${metadata.clientId}" does not match metadata URL "${metadataUrl}"`);
	if (!metadata.clientName?.trim()) throw new Error("client_name is required and must not be empty");
	const redirectUris = requireValidRedirectUris(metadata.redirectUris, validateRedirectUriSafety);
	if ("client_secret" in raw || "client_secret_expires_at" in raw) throw new Error("CIMD documents must not contain client secrets");
	const jwks = parsePublicJwks(raw.jwks);
	const privateKeyJwt = metadata.tokenEndpointAuthMethod === "private_key_jwt" || !!metadata.tokenEndpointAuthMethodsSupported?.includes("private_key_jwt") ? resolvePrivateKeyJwtKeys(metadata, jwks) : void 0;
	const clientAssertionKeys = privateKeyJwt && "keys" in privateKeyJwt ? privateKeyJwt.keys : void 0;
	let capabilities;
	try {
		capabilities = negotiateCimdClientCapabilities(server, {
			tokenEndpointAuthMethod: metadata.tokenEndpointAuthMethod,
			tokenEndpointAuthMethodsSupported: metadata.tokenEndpointAuthMethodsSupported,
			grantTypes: metadata.grantTypes ?? ["authorization_code"],
			responseTypes: metadata.responseTypes ?? ["code"]
		}, { privateKeyJwt: clientAssertionKeys !== void 0 });
	} catch (error) {
		if (privateKeyJwt && "problem" in privateKeyJwt) throw new Error(privateKeyJwt.problem);
		throw error;
	}
	return {
		...pickDisplayMetadata(metadata),
		clientId: metadata.clientId,
		clientName: metadata.clientName,
		redirectUris,
		...capabilities,
		...capabilities.tokenEndpointAuthMethods.includes("private_key_jwt") ? { clientAssertionKeys } : {}
	};
}
/** The response body failed in transit: the origin is unavailable, unlike a body that arrived and is invalid. */
var ClientMetadataBodyReadError = class extends Error {};
function readStreamChunk(reader, signal) {
	if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
	return new Promise((resolve, reject) => {
		const abort = () => {
			reader.cancel().catch(() => void 0);
			reject(new DOMException("Aborted", "AbortError"));
		};
		signal.addEventListener("abort", abort, { once: true });
		reader.read().then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
	});
}
async function readJsonWithSizeLimit(response, maxBytes, signal) {
	const contentLength = response.headers.get("Content-Length");
	if (contentLength !== null) {
		const declaredSize = Number(contentLength);
		if (Number.isFinite(declaredSize) && declaredSize > maxBytes) {
			await response.body?.cancel().catch(() => void 0);
			throw new Error(`Client metadata exceeds size limit: ${contentLength} bytes (max ${maxBytes})`);
		}
	}
	const reader = response.body?.getReader();
	if (!reader) throw new Error("Client metadata response body is empty");
	const chunks = [];
	let totalSize = 0;
	while (true) {
		const { done, value } = await readStreamChunk(reader, signal).catch((error) => {
			if (signal.aborted) throw error;
			throw new ClientMetadataBodyReadError(`Client metadata response body could not be read: ${error instanceof Error ? error.message : String(error)}`);
		});
		if (done) break;
		if (!value) continue;
		totalSize += value.length;
		if (totalSize > maxBytes) {
			await reader.cancel().catch(() => void 0);
			throw new Error(`Response exceeded size limit of ${maxBytes} bytes`);
		}
		chunks.push(value);
	}
	if (signal.aborted) throw new DOMException("Aborted", "AbortError");
	const bytes = new Uint8Array(totalSize);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	let text;
	try {
		text = new TextDecoder("utf-8", {
			fatal: true,
			ignoreBOM: false
		}).decode(bytes);
	} catch {
		throw new Error("Client metadata response is not valid UTF-8");
	}
	try {
		return {
			value: JSON.parse(text),
			text,
			bytes
		};
	} catch {
		throw new Error("Client metadata response is not valid JSON");
	}
}
/**
* Fetches the document at exactly `metadataUrl`. Redirects are not followed: the client ID is
* only an identity when the document came from that URL, so a URL that redirects elsewhere (an
* OAuth error redirect on this server's own host, a URL shortener) must not lend its host to a
* document served by another (draft-ietf-oauth-client-id-metadata-document-01 and later).
*/
function fetchCimdOrigin(metadataUrl, signal) {
	return fetch(metadataUrl, {
		headers: {
			Accept: "application/json",
			"Cache-Control": "no-store",
			"User-Agent": OUTBOUND_USER_AGENT
		},
		signal,
		cache: "no-store",
		redirect: "manual"
	});
}
async function openCimdCache() {
	if (typeof caches === "undefined") return void 0;
	try {
		return await caches.open(CIMD_CACHE_NAME);
	} catch {
		return;
	}
}
/**
* Shared-cache lifetime derived from the origin's Cache-Control directives,
* bounded by the server-side cap the CIMD draft permits (§5.2 "MAY define its
* own upper and/or lower bounds on an acceptable cache lifetime"). Returns
* undefined when the response must not be stored.
*/
function cacheTtlSeconds(response) {
	const cacheControl = response.headers.get("Cache-Control");
	if (cacheControl === null || /(?:^|,)\s*(?:no-cache|no-store|private)\b/i.test(cacheControl)) return void 0;
	const directive = /(?:^|,)\s*s-maxage\s*=\s*"?(\d+)/i.exec(cacheControl) ?? /(?:^|,)\s*max-age\s*=\s*"?(\d+)/i.exec(cacheControl);
	if (!directive) return void 0;
	const ttl = Math.min(Number(directive[1]), CIMD_CACHE_MAX_TTL_SECONDS);
	return ttl > 0 ? ttl : void 0;
}
async function cacheValidatedDocument(cache, metadataUrl, response, bytes) {
	if (!cache) return;
	const ttl = cacheTtlSeconds(response);
	if (ttl === void 0) return;
	const headers = new Headers({ "Cache-Control": `public, max-age=${ttl}` });
	for (const name of [
		"Content-Type",
		"ETag",
		"Last-Modified"
	]) {
		const value = response.headers.get(name);
		if (value !== null) headers.set(name, value);
	}
	try {
		await cache.put(metadataUrl, new Response(bytes, {
			status: 200,
			headers
		}));
	} catch {}
}
/**
* Resolves a previously validated cache entry. A stored document that stops
* validating (changed server capabilities, stricter rules after an upgrade)
* is evicted so the caller re-resolves from origin in the same request;
* timeout aborts propagate instead.
*/
async function tryResolveFromCache(cache, metadataUrl, server, signal) {
	let cached;
	try {
		cached = await cache?.match(metadataUrl);
	} catch {
		return;
	}
	if (!cached) return void 0;
	try {
		const { value } = await readJsonWithSizeLimit(cached, CIMD_MAX_SIZE_BYTES, signal);
		return resolveClientIdMetadataDocument(metadataUrl, value, server);
	} catch (error) {
		if (signal.aborted) throw error;
		try {
			await cache?.delete(metadataUrl);
		} catch {}
		return;
	}
}
/**
* Origin answers that say the host is having trouble, not that the document is
* gone or refused: 404 (the Oct 2026 ChatGPT outage), 408, 429 and 5xx. A 403
* or other 4xx may be the owner enforcing access, and 410 is the owner
* withdrawing the document, so neither falls back.
*/
function isOriginOutageStatus(status) {
	return status === 404 || status === 408 || status === 429 || status >= 500;
}
async function lastGoodKey(metadataUrl) {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(metadataUrl));
	return `${CIMD_LAST_GOOD_KEY_PREFIX}${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
function parseLastGoodDocument(value) {
	if (typeof value !== "object" || value === null) return void 0;
	const { document, storedAt } = value;
	if (typeof document !== "string" || typeof storedAt !== "number") return void 0;
	return {
		document,
		storedAt
	};
}
/**
* Records a freshly validated document. Skips the write when the stored copy
* has the same text and was written within the last hour: every data center
* refetches once per cache lifetime, and KV allows one write per key per
* second. Best effort; a storage failure must not fail OAuth.
*/
async function saveLastGoodDocument(store, metadataUrl, document, maxAgeSeconds) {
	const now = Math.floor(Date.now() / 1e3);
	try {
		const key = await lastGoodKey(metadataUrl);
		const stored = parseLastGoodDocument(await store.get(key, { type: "json" }));
		const rewriteAfter = Math.min(CIMD_LAST_GOOD_REWRITE_SECONDS, maxAgeSeconds / 2);
		if (stored?.document === document && now - stored.storedAt < rewriteAfter) return;
		const value = {
			document,
			storedAt: now
		};
		await store.put(key, JSON.stringify(value), { expirationTtl: maxAgeSeconds });
	} catch {}
}
async function deleteLastGoodDocument(store, metadataUrl) {
	try {
		await store.delete(await lastGoodKey(metadataUrl));
	} catch {}
}
/**
* Resolves the last-good copy when the origin is unavailable. The copy is held
* to the same size limit and validation as a fresh document, so a stored copy
* that no longer validates (stricter rules after an upgrade) is never used.
* On success the copy is also put in the Cache API briefly, so the data center
* stops sending every request to a host that is down or rate limiting it.
*/
async function tryResolveLastGood(store, cache, metadataUrl, server, maxAgeSeconds) {
	try {
		const stored = parseLastGoodDocument(await store.get(await lastGoodKey(metadataUrl), { type: "json" }));
		if (!stored) return void 0;
		const remaining = stored.storedAt + maxAgeSeconds - Math.floor(Date.now() / 1e3);
		if (!(remaining > 0)) return void 0;
		const bytes = new TextEncoder().encode(stored.document);
		if (bytes.byteLength > CIMD_MAX_SIZE_BYTES) return void 0;
		const resolved = resolveClientIdMetadataDocument(metadataUrl, JSON.parse(stored.document), server);
		const cacheHeaders = { "Cache-Control": `public, max-age=${Math.min(CIMD_LAST_GOOD_CACHE_SECONDS, remaining)}` };
		await cacheValidatedDocument(cache, metadataUrl, new Response(null, { headers: cacheHeaders }), bytes);
		return {
			resolved,
			storedAt: stored.storedAt
		};
	} catch {
		return;
	}
}
/**
* Fetches, bounds, parses, validates, and negotiates a Client ID Metadata
* Document into the single effective client configuration used by OAuth flows.
*
* Every validated document is kept in `store` as the last-good copy for 24
* hours after the last successful fetch. When the origin times out, fails at
* the network level, or answers 404, 408, 429 or 5xx, the last-good copy is
* used in its place. A 410 deletes it. `fallback` changes the lifetime or the
* clients it applies to, and `false` keeps no copy.
*/
async function fetchClientIdMetadataDocument(metadataUrl, server, store, fallback = true) {
	validateClientIdentifierUrl(metadataUrl);
	const options = fallback === true ? {} : fallback;
	const maxAgeSeconds = options && (!options.eligible || options.eligible(metadataUrl)) ? options.maxAgeSeconds ?? CIMD_LAST_GOOD_TTL_SECONDS : void 0;
	const abortController = new AbortController();
	const timeoutId = setTimeout(() => abortController.abort(), CIMD_FETCH_TIMEOUT_MS);
	const cache = await openCimdCache();
	let originUnavailable = false;
	try {
		const cachedDocument = await tryResolveFromCache(cache, metadataUrl, server, abortController.signal);
		if (cachedDocument) return cachedDocument;
		const response = await fetchCimdOrigin(metadataUrl, abortController.signal).catch((error) => {
			originUnavailable = true;
			throw error;
		});
		if (isRedirectResponse(response)) {
			await response.body?.cancel().catch(() => void 0);
			await deleteLastGoodDocument(store, metadataUrl);
			throw new Error(`Client metadata URL redirects (HTTP ${response.status}); redirects are not followed`);
		}
		if (!response.ok) {
			await response.body?.cancel().catch(() => void 0);
			originUnavailable = isOriginOutageStatus(response.status);
			if (response.status === 410) await deleteLastGoodDocument(store, metadataUrl);
			throw new Error(`Failed to fetch client metadata: HTTP ${response.status}`);
		}
		const { value, text, bytes } = await readJsonWithSizeLimit(response, CIMD_MAX_SIZE_BYTES, abortController.signal).catch((error) => {
			originUnavailable = error instanceof ClientMetadataBodyReadError;
			throw error;
		});
		const resolved = resolveClientIdMetadataDocument(metadataUrl, value, server);
		clearTimeout(timeoutId);
		await Promise.all([cacheValidatedDocument(cache, metadataUrl, response, bytes), maxAgeSeconds !== void 0 && saveLastGoodDocument(store, metadataUrl, text, maxAgeSeconds)]);
		return resolved;
	} catch (error) {
		const timedOut = abortController.signal.aborted;
		const originError = timedOut ? /* @__PURE__ */ new Error(`Client metadata fetch timed out after ${CIMD_FETCH_TIMEOUT_MS}ms`) : error;
		if (maxAgeSeconds !== void 0 && (timedOut || originUnavailable)) {
			const lastGood = await tryResolveLastGood(store, cache, metadataUrl, server, maxAgeSeconds);
			if (lastGood) {
				const ageSeconds = Math.max(0, Math.floor(Date.now() / 1e3) - lastGood.storedAt);
				const reason = originError instanceof Error ? originError.message : String(originError);
				console.warn(`CIMD origin unavailable for ${metadataUrl}, using copy stored ${ageSeconds}s ago: ${reason}`);
				return lastGood.resolved;
			}
		}
		throw originError;
	} finally {
		clearTimeout(timeoutId);
	}
}

//#endregion
//#region src/ema/validators.ts
/**
* Validate the JOSE header of an ID-JAG. Enforces the `typ=oauth-id-jag+jwt`
* marker (RFC 8725 §3.11) and an `alg` within the AS's global allowlist.
* Per-issuer `algorithms` is checked separately in `resolveTrustedIssuer`.
*
* `typ` is a media type, so it is compared case-insensitively and may carry the
* `application/` prefix that RFC 7515 §4.1.9 recommends omitting.
*/
function validateIdJagHeader(header, expectedTyp, supportedAlgs) {
	if (header.crit !== void 0 || header.b64 !== void 0) return err({ reason: "assertion_malformed" });
	const typ = header.typ;
	const normalizedTyp = typeof typ === "string" ? typ.toLowerCase() : void 0;
	const expected = expectedTyp.toLowerCase();
	if (normalizedTyp !== expected && normalizedTyp !== `application/${expected}`) return err({
		reason: "invalid_typ",
		got: typ
	});
	const alg = header.alg;
	if (typeof alg !== "string" || alg === "none" || !supportedAlgs.has(alg)) return err({
		reason: "invalid_alg",
		got: alg
	});
	const kid = header.kid;
	if (kid !== void 0 && (typeof kid !== "string" || kid.length === 0)) return err({ reason: "assertion_malformed" });
	return ok({
		typ,
		alg,
		kid
	});
}
/**
* Resolve the `iss` claim through the deployer-supplied resolver, then
* validate the returned configuration before signature verification ever
* runs against it.
*
* Every trust failure here collapses to `issuer_not_trusted` so an attacker
* cannot distinguish "unknown IdP" from "resolver returned a malformed
* config". An `alg` outside the issuer's allowlist is reported as
* `invalid_alg` so the deployer can see it in `onError`; both reach the
* client as the same generic `invalid_grant` "Invalid assertion".
*
* The resolver's returned `issuer` field MUST equal the input `iss`.
* Otherwise a buggy resolver could be tricked into returning a config
* for IdP B while validating a JWT that claims to be from IdP A,
* which would let an attacker forge any IdP they like (since the JWKS
* would be fetched from B's URI).
*/
async function resolveTrustedIssuer(input) {
	const { iss, alg, resolver, env, request, clientInfo } = input;
	if (typeof iss !== "string" || iss.length === 0) return err({
		reason: "invalid_claim",
		claim: "iss"
	});
	let resolved;
	try {
		resolved = await resolver({
			iss,
			env,
			request,
			clientInfo
		});
	} catch {
		return err({
			reason: "issuer_not_trusted",
			iss
		});
	}
	if (!resolved) return err({
		reason: "issuer_not_trusted",
		iss
	});
	if (resolved.issuer !== iss) return err({
		reason: "issuer_not_trusted",
		iss
	});
	if (!isWellFormedTrustedIssuer(resolved)) return err({
		reason: "issuer_not_trusted",
		iss
	});
	if (!(resolved.algorithms ?? [EMA_DEFAULT_JWT_ALGORITHM]).includes(alg)) return err({
		reason: "invalid_alg",
		got: alg
	});
	return ok(resolved);
}
/**
* Per-request structural validation of an `EmaTrustedIssuer` returned by
* a dynamic resolver. Mirrors the construction-time checks that the
* static-array shape used to get for free.
*/
function isWellFormedTrustedIssuer(issuer) {
	let issuerUrl;
	try {
		issuerUrl = new URL(issuer.issuer);
	} catch {
		return false;
	}
	if (issuerUrl.protocol !== "https:") return false;
	let jwksUrl;
	try {
		jwksUrl = new URL(issuer.jwksUri);
	} catch {
		return false;
	}
	if (jwksUrl.protocol !== "https:") return false;
	const algorithms = issuer.algorithms ?? [EMA_DEFAULT_JWT_ALGORITHM];
	if (algorithms.length === 0) return false;
	for (const alg of algorithms) if (!EMA_SUPPORTED_JWT_ALGORITHMS.has(alg)) return false;
	if (issuer.audience !== void 0) try {
		new URL(issuer.audience);
	} catch {
		return false;
	}
	return true;
}
/**
* Validate the ID-JAG claims and produce a typed `ValidatedIdJag`.
*
* Enforces (in order):
*   - presence + type of `iss`, `sub`, `aud`, `client_id`, `jti`, `exp`, `iat`
*   - `aud` is the AS's expected audience, as a string or single-element array
*   - `iss` is not the expected audience (ID-JAG §9.3: never redeem a self-issued ID-JAG)
*   - unsupported authorization-bearing claims fail closed
*   - `client_id` matches the authenticated client
*   - `exp` is in the future
*   - `iat` is not more than `clockSkewSeconds` in the future
*   - `nbf` (if present) is ≤ `now + clockSkewSeconds`
*   - `exp - iat` does not exceed `maxAssertionLifetimeSeconds + clockSkewSeconds`
*   - `scope` (if present) conforms to RFC 6749 §3.3 grammar
*   - optional `resource` is a valid RFC 8707 URI, or an array of them, one of which matches
*     the resource the token is for
*   - the configured resource is used when `resource` is omitted
*   - optional `tenant`, `aud_tenant`, `aud_sub`, `acr`, `amr`, `auth_time`, `sub_id` with
*     another type than `EmaIdJagClaims` declares are dropped and listed in `ignoredClaims`
*/
function validateIdJagClaims(input) {
	const { rawClaims, trustedIssuer, expectedAudience, clientId, configuredResource } = input;
	const { now, clockSkewSeconds, maxAssertionLifetimeSeconds } = input;
	const iss = readRequiredString(rawClaims, "iss");
	if (!iss.ok) return iss;
	if (iss.value !== trustedIssuer.issuer) return err({
		reason: "issuer_not_trusted",
		iss: iss.value
	});
	const sub = readRequiredString(rawClaims, "sub");
	if (!sub.ok) return sub;
	const aud = readAudienceClaim(rawClaims);
	if (!aud.ok) return aud;
	for (const claim of ["authorization_details", "cnf"]) if (rawClaims[claim] !== void 0) return err({
		reason: "unsupported_claim",
		claim
	});
	const claimResources = readIdJagResourceClaim(rawClaims);
	if (!claimResources.ok) return claimResources;
	const claimClientId = readRequiredString(rawClaims, "client_id");
	if (!claimClientId.ok) return claimClientId;
	const jti = readRequiredString(rawClaims, "jti");
	if (!jti.ok) return jti;
	const exp = readNumericDateClaim(rawClaims, "exp");
	if (!exp.ok) return exp;
	const iat = readNumericDateClaim(rawClaims, "iat");
	if (!iat.ok) return iat;
	if ((Array.isArray(aud.value) ? aud.value[0] : aud.value) !== expectedAudience) return err({
		reason: "aud_mismatch",
		expected: expectedAudience,
		got: aud.value
	});
	if (iss.value === expectedAudience) return err({
		reason: "self_issued",
		iss: iss.value
	});
	if (claimClientId.value !== clientId) return err({
		reason: "client_id_mismatch",
		expected: clientId,
		got: claimClientId.value
	});
	if (exp.value + clockSkewSeconds <= now) return err({
		reason: "expired",
		exp: exp.value,
		now
	});
	if (iat.value > now + clockSkewSeconds) return err({
		reason: "iat_in_future",
		iat: iat.value,
		now,
		skew: clockSkewSeconds
	});
	if (rawClaims.nbf !== void 0) {
		const nbf = readNumericDateClaim(rawClaims, "nbf");
		if (!nbf.ok) return nbf;
		if (nbf.value > now + clockSkewSeconds) return err({
			reason: "nbf_in_future",
			nbf: nbf.value,
			now,
			skew: clockSkewSeconds
		});
	}
	const lifetime = exp.value - iat.value;
	if (lifetime > maxAssertionLifetimeSeconds + clockSkewSeconds) return err({
		reason: "lifetime_too_long",
		lifetime,
		max: maxAssertionLifetimeSeconds
	});
	let scope;
	let assertionScopes = [];
	if (rawClaims.scope !== void 0) {
		const parsed = readRequiredString(rawClaims, "scope");
		if (!parsed.ok) return parsed;
		const tokens = parsed.value.split(" ").filter(Boolean);
		for (const token of tokens) if (!isValidOAuthScopeToken(token)) return err({
			reason: "invalid_claim",
			claim: "scope"
		});
		scope = parsed.value;
		assertionScopes = tokens;
	}
	if (claimResources.value !== void 0) {
		const invalid = claimResources.value.find((entry) => !validateResourceUri(entry));
		if (invalid !== void 0) return err({
			reason: "resource_invalid",
			resource: invalid
		});
	}
	const targetResource = typeof configuredResource === "function" ? configuredResource(claimResources.value) : configuredResource;
	let resource = targetResource;
	if (claimResources.value !== void 0) {
		const matched = claimResources.value.find((entry) => resourceMatches(entry, targetResource));
		if (matched === void 0) return err({
			reason: "resource_mismatch",
			expected: targetResource,
			got: claimResources.value.length === 1 ? claimResources.value[0] : claimResources.value
		});
		resource = matched;
	}
	const ignoredClaims = findMalformedIdentityClaims(rawClaims);
	const passedThrough = { ...rawClaims };
	for (const claim of ignoredClaims) delete passedThrough[claim];
	return ok({
		claims: {
			...passedThrough,
			iss: iss.value,
			sub: sub.value,
			aud: aud.value,
			resource,
			client_id: claimClientId.value,
			jti: jti.value,
			exp: exp.value,
			iat: iat.value,
			scope
		},
		resource,
		configuredResource: targetResource,
		assertionScopes,
		ignoredClaims
	});
}
/**
* Read the optional ID-JAG `resource` claim: one resource URI, or a non-empty array of them
* (ID-JAG §3.1). `undefined` when the claim is absent. Only the shape is checked here;
* `validateIdJagClaims` checks each entry is an RFC 8707 URI.
*/
function readIdJagResourceClaim(claims) {
	const value = claims.resource;
	if (value === void 0) return ok(void 0);
	const entries = typeof value === "string" ? [value] : value;
	if (!Array.isArray(entries) || entries.length === 0) return err({
		reason: "invalid_claim",
		claim: "resource"
	});
	for (const entry of entries) if (typeof entry !== "string" || entry.length === 0) return err({
		reason: "invalid_claim",
		claim: "resource"
	});
	return ok(entries);
}
/**
* The optional identity claims typed on `EmaIdJagClaims` that are present with another type,
* such as an `amr` string instead of an array.
*/
function findMalformedIdentityClaims(claims) {
	const malformed = [];
	for (const claim of [
		"tenant",
		"aud_tenant",
		"aud_sub",
		"acr"
	]) {
		const value = claims[claim];
		if (value !== void 0 && (typeof value !== "string" || value.length === 0)) malformed.push(claim);
	}
	const amr = claims.amr;
	if (amr !== void 0 && !(Array.isArray(amr) && amr.every((method) => typeof method === "string"))) malformed.push("amr");
	if (claims.auth_time !== void 0 && !readNumericDateClaim(claims, "auth_time").ok) malformed.push("auth_time");
	const subId = claims.sub_id;
	if (subId !== void 0 && (typeof subId !== "object" || subId === null || Array.isArray(subId) || typeof subId.format !== "string")) malformed.push("sub_id");
	return malformed;
}
/**
* Parse the `scope` parameter of the token request and downscope it to the
* assertion's own scope claim. If the request omits `scope`, the assertion's
* scopes are used directly.
*/
function parseEmaScopeParam(scope, assertionScopes) {
	let requested;
	if (scope === void 0) requested = [...assertionScopes];
	else if (typeof scope === "string") {
		const tokens = scope.split(" ").filter(Boolean);
		for (const token of tokens) if (!isValidOAuthScopeToken(token)) return err({ reason: "invalid_scope_param" });
		requested = tokens;
	} else if (Array.isArray(scope) && scope.every((value) => typeof value === "string")) {
		requested = [];
		for (const part of scope) {
			const tokens = part.split(" ").filter(Boolean);
			for (const token of tokens) if (!isValidOAuthScopeToken(token)) return err({ reason: "invalid_scope_param" });
			requested.push(...tokens);
		}
	} else return err({ reason: "invalid_scope_param" });
	if (assertionScopes.length > 0) {
		const allowed = new Set(assertionScopes);
		requested = requested.filter((token) => allowed.has(token));
	}
	return ok(requested);
}
/**
* Validate the shape of the value returned by the deployer's `mapClaims`
* callback. A `null` return is treated as a deny decision.
*
* The `userId.includes(':')` rejection mirrors the opaque token format
* (`userId:grantId:secret`) used elsewhere in this provider.
*/
function validateEmaMapperResult(result) {
	if (result === null) return err({ reason: "mapper_denied" });
	if (typeof result !== "object") return err({ reason: "invalid_mapped_user" });
	const r = result;
	if (typeof r.userId !== "string" || r.userId.length === 0 || r.userId.includes(":")) return err({ reason: "invalid_mapped_user" });
	if (!Array.isArray(r.scope) || !r.scope.every((s) => typeof s === "string" && isValidOAuthScopeToken(s))) return err({ reason: "invalid_mapped_scope" });
	if (!("props" in r) || r.props === void 0) return err({ reason: "invalid_mapped_props" });
	if (r.accessTokenTTL !== void 0) {
		if (typeof r.accessTokenTTL !== "number" || !Number.isFinite(r.accessTokenTTL) || r.accessTokenTTL <= 0) return err({ reason: "invalid_mapped_ttl" });
	}
	return ok({
		userId: r.userId,
		scope: r.scope,
		props: r.props,
		metadata: r.metadata,
		accessTokenTTL: r.accessTokenTTL
	});
}
/**
* Compute the access token TTL: mapper override wins, otherwise the AS
* default. The assertion's `exp` is the lifetime of the grant, not of the
* issued token (RFC 7523 §3); we only re-check it here to catch the
* TOCTOU window between claim validation and token mint.
*/
function computeEmaAccessTokenTTL(input) {
	const { configuredDefaultSeconds, assertionExp, mapperTtl, now, clockSkewSeconds, minTtlSeconds } = input;
	if (assertionExp + clockSkewSeconds <= now) return err({ reason: "assertion_expired_after_processing" });
	const ttl = mapperTtl ?? configuredDefaultSeconds;
	if (ttl < minTtlSeconds) return err({ reason: "invalid_mapped_ttl" });
	return ok(ttl);
}
function readRequiredString(claims, claimName) {
	const value = claims[claimName];
	if (typeof value !== "string" || value.length === 0) return err({
		reason: "invalid_claim",
		claim: claimName
	});
	return ok(value);
}
function readAudienceClaim(claims) {
	const aud = claims.aud;
	if (typeof aud === "string" && aud.length > 0) return ok(aud);
	if (Array.isArray(aud) && aud.length === 1 && typeof aud[0] === "string" && aud[0].length > 0) return ok(aud);
	return err({
		reason: "invalid_claim",
		claim: "aud"
	});
}
function readNumericDateClaim(claims, claimName) {
	const value = claims[claimName];
	if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return err({
		reason: "invalid_claim",
		claim: claimName
	});
	return ok(value);
}

//#endregion
//#region src/oauth-resource-server.ts
const PROTECTED_RESOURCE_WELL_KNOWN_PREFIX$1 = "/.well-known/oauth-protected-resource";
const NO_CACHE_HEADERS$1 = {
	"Cache-Control": "no-store",
	Pragma: "no-cache"
};
/**
* The response for a valid token that lacks the scopes an operation needs (RFC 6750 §3.1,
* MCP scope challenge handling): `403` with `WWW-Authenticate: Bearer error="insufficient_scope"`,
* the `scope` the operation requires and the `resource_metadata` URL the client already knows.
* Name every scope the operation needs in one response; clients treat the list as complete.
*
* ```ts
* if (!ctx.auth.scope.includes('calendar:write')) return insufficientScope(ctx.auth, ['calendar:write']);
* ```
*/
function insufficientScope(auth, scope, description) {
	if (!Array.isArray(scope) || scope.length === 0 || scope.some((value) => typeof value !== "string" || !isValidOAuthScopeToken(value))) throw new TypeError("insufficientScope requires at least one valid OAuth scope token");
	let challenge = `Bearer realm="OAuth", error="insufficient_scope", scope="${[...new Set(scope)].join(" ")}"`;
	challenge += `, resource_metadata="${getResourceMetadataUrl(auth.audience)}"`;
	if (description !== void 0) {
		const quotable = description.replace(/["\\]/g, "").replace(/[^\x21-\x7e]+/g, " ").trim();
		if (quotable) challenge += `, error_description="${quotable}"`;
	}
	return new Response(JSON.stringify({
		error: "insufficient_scope",
		...description !== void 0 ? { error_description: description } : {}
	}), {
		status: 403,
		headers: {
			...NO_CACHE_HEADERS$1,
			"Content-Type": "application/json",
			"WWW-Authenticate": challenge
		}
	});
}
/**
* One OAuth protected resource, in the authorization server's Worker or its own. Publishes
* RFC 9728 metadata, challenges unauthenticated requests, validates the bearer token through
* the configured `validateToken`, enforces audience and expiry on what it returns, and routes
* only the canonical resource and its descendants to the application handler.
*
* `export default new OAuthResourceServer({ … })`, or dispatch to `fetch()` from your own
* router, exactly as with `OAuthAuthorizationServer`.
*/
var OAuthResourceServer = class {
	#options;
	#validated;
	constructor(options) {
		this.#validated = validateOptions(options);
		this.#options = options;
	}
	async fetch(request, env, ctx) {
		const options = this.#options;
		const validated = this.#validated;
		const url = new URL(request.url);
		if (isProtectedResourceMetadataPath(url)) {
			if (request.method === "OPTIONS") return withCorsHeaders(new Response(null, {
				status: 204,
				headers: { "Content-Length": "0" }
			}), request);
			if (!isMetadataUrlRequest(url, validated.metadataUrl)) return withCorsHeaders(new Response(null, { status: 404 }), request);
			if (request.method !== "GET" && request.method !== "HEAD") return withCorsHeaders(new Response(null, {
				status: 405,
				headers: { Allow: "GET, HEAD, OPTIONS" }
			}), request);
			const metadata = Response.json(validated.metadata, { headers: NO_CACHE_HEADERS$1 });
			return withCorsHeaders(request.method === "HEAD" ? new Response(null, {
				status: 200,
				headers: metadata.headers
			}) : metadata, request);
		}
		if (!isCanonicalResourceRequest(url, validated.resourceUrl)) return new Response(null, { status: 404 });
		if (request.method === "OPTIONS") return withCorsHeaders(new Response(null, {
			status: 204,
			headers: { "Content-Length": "0" }
		}), request);
		const token = parseBearerToken(request.headers.get("Authorization"));
		if (!token) return withCorsHeaders(createBearerChallenge(url, validated, false), request);
		let validation;
		try {
			validation = await options.validateToken(env, request)(validated.resource, token);
		} catch (error) {
			if (error instanceof OAuthError) return withCorsHeaders(createOAuthErrorResponse(error, url, validated), request);
			return withCorsHeaders(createValidationUnavailableResponse(), request);
		}
		if (!isValidTokenValidation(validation, validated.resource)) return withCorsHeaders(createBearerChallenge(url, validated, true), request);
		const context = ctx;
		context.props = validation.props;
		context.auth = {
			token,
			audience: validated.resource,
			...validation.expiresAt !== void 0 ? { expiresAt: validation.expiresAt } : {},
			scope: [...validation.scope ?? []],
			...validation.userId !== void 0 ? { userId: validation.userId } : {},
			...validation.clientId !== void 0 ? { clientId: validation.clientId } : {}
		};
		const handler = options.handler;
		return withCorsHeaders(isEntrypointClass(handler) ? await new handler(context, env).fetch(request) : await handler.fetch(request, env, context), request);
	}
};
function validateOptions(options) {
	if (!options || typeof options !== "object") throw new TypeError("OAuth resource server options are required");
	if (!options.handler || !isEntrypointClass(options.handler) && typeof options.handler.fetch !== "function") throw new TypeError("handler must provide a fetch function or extend WorkerEntrypoint");
	if (typeof options.validateToken !== "function") throw new TypeError("validateToken must be a function");
	const resource = options.resourceMetadata?.resource;
	const resourceUrl = parseCanonicalUrl(resource);
	if (!resourceUrl) throw new TypeError("resourceMetadata.resource must be a canonical absolute HTTPS URI without a fragment (http is accepted only on a loopback host)");
	if (isProtectedResourceMetadataPath(resourceUrl)) throw new TypeError(`resourceMetadata.resource must not be inside the ${PROTECTED_RESOURCE_WELL_KNOWN_PREFIX$1} namespace`);
	const authorizationServers = options.resourceMetadata.authorization_servers;
	if (!Array.isArray(authorizationServers) || authorizationServers.length === 0) throw new TypeError("resourceMetadata.authorization_servers must contain at least one issuer");
	for (const issuer of authorizationServers) {
		const issuerUrl = parseCanonicalUrl(issuer);
		if (!issuerUrl || issuerUrl.search || issuerUrl.hash) throw new TypeError("resourceMetadata.authorization_servers must contain canonical HTTPS issuer URLs (http is accepted only on a loopback host)");
	}
	const bearerMethods = options.resourceMetadata.bearer_methods_supported;
	if (bearerMethods !== void 0 && (bearerMethods.length !== 1 || bearerMethods[0] !== "header")) throw new TypeError("resourceMetadata.bearer_methods_supported only supports 'header'");
	const configuredScopes = resolveRequiredScopes(options.requiredScopes, options.resourceMetadata.scopes_supported) ?? [];
	if (configuredScopes.some((scope) => typeof scope !== "string" || !isValidOAuthScopeToken(scope))) throw new TypeError("requiredScopes (or the deprecated resourceMetadata.scopes_supported) must contain valid OAuth scope tokens");
	const resourceScopes = baselineResourceScopes(configuredScopes);
	return {
		resource,
		resourceUrl,
		metadataUrl: new URL(getResourceMetadataUrl(resource)),
		metadata: {
			resource,
			authorization_servers: [...authorizationServers],
			...resourceScopes.length ? { scopes_supported: resourceScopes } : {},
			bearer_methods_supported: bearerMethods ? [...bearerMethods] : ["header"],
			...options.resourceMetadata.resource_name !== void 0 ? { resource_name: options.resourceMetadata.resource_name } : {}
		}
	};
}
function parseCanonicalUrl(value) {
	if (typeof value !== "string" || !validateResourceUri(value)) return null;
	let parsed;
	try {
		parsed = new URL(value);
	} catch {
		return null;
	}
	if (!hasAcceptedCanonicalScheme(parsed) || parsed.username || parsed.password || parsed.protocol !== parsed.protocol.toLowerCase() || parsed.hostname !== parsed.hostname.toLowerCase()) return null;
	if (parsed.href !== value && parsed.origin !== value) return null;
	return parsed;
}
function getResourceMetadataUrl(resource) {
	const parsed = new URL(resource);
	const suffix = parsed.pathname === "/" ? "" : parsed.pathname;
	return `${parsed.origin}${PROTECTED_RESOURCE_WELL_KNOWN_PREFIX$1}${suffix}${parsed.search}`;
}
/** The same test the combined provider applies to its handlers. */
function isEntrypointClass(handler) {
	return typeof handler === "function" && handler.prototype instanceof WorkerEntrypoint;
}
function isProtectedResourceMetadataPath(url) {
	return url.pathname === PROTECTED_RESOURCE_WELL_KNOWN_PREFIX$1 || url.pathname.startsWith(`${PROTECTED_RESOURCE_WELL_KNOWN_PREFIX$1}/`);
}
function isMetadataUrlRequest(requestUrl, metadataUrl) {
	return requestUrl.origin === metadataUrl.origin && requestUrl.pathname === metadataUrl.pathname && requestCarriesResourceQuery(requestUrl, metadataUrl);
}
function isCanonicalResourceRequest(requestUrl, resourceUrl) {
	if (requestUrl.origin !== resourceUrl.origin) return false;
	if (!requestCarriesResourceQuery(requestUrl, resourceUrl)) return false;
	const resourcePath = resourceUrl.pathname;
	if (requestUrl.pathname === resourcePath) return true;
	if (resourcePath === "/") return requestUrl.pathname.startsWith("/");
	const descendantPrefix = resourcePath.endsWith("/") ? resourcePath : `${resourcePath}/`;
	return requestUrl.pathname.startsWith(descendantPrefix);
}
function parseBearerToken(authorization) {
	if (!authorization) return null;
	return /^Bearer[\t ]+([^\s,]+)$/i.exec(authorization)?.[1] || null;
}
function isValidTokenValidation(validation, canonicalResource) {
	if (!validation || typeof validation !== "object") return false;
	if (typeof validation.audience !== "string" || !resourceMatches(validation.audience, canonicalResource)) return false;
	if (!Object.prototype.hasOwnProperty.call(validation, "props")) return false;
	if (validation.expiresAt !== void 0) {
		if (typeof validation.expiresAt !== "number" || !Number.isFinite(validation.expiresAt)) return false;
		if (validation.expiresAt <= Date.now() / 1e3) return false;
	}
	if (validation.scope !== void 0) {
		if (!Array.isArray(validation.scope)) return false;
		if (validation.scope.some((scope) => typeof scope !== "string" || !isValidOAuthScopeToken(scope))) return false;
	}
	if (validation.userId !== void 0 && typeof validation.userId !== "string") return false;
	if (validation.clientId !== void 0 && typeof validation.clientId !== "string") return false;
	return true;
}
function createBearerChallenge(requestUrl, validated, invalidToken) {
	let challenge = "Bearer realm=\"OAuth\"";
	if (isCanonicalResourceRequest(requestUrl, validated.resourceUrl)) challenge += `, resource_metadata="${validated.metadataUrl.href}"`;
	if (invalidToken) challenge += ", error=\"invalid_token\"";
	const scopes = validated.metadata.scopes_supported;
	if (scopes && scopes.length > 0) challenge += `, scope="${scopes.join(" ")}"`;
	return new Response(null, {
		status: 401,
		headers: {
			...NO_CACHE_HEADERS$1,
			"WWW-Authenticate": challenge
		}
	});
}
/**
* A validator's `OAuthError` as the response. RFC 6750 fixes `invalid_token` at `401` and
* `insufficient_scope` at `403`, each with a Bearer challenge (unless the error brings its own);
* any other code keeps the error's status and headers, such as a `429` with `Retry-After`.
*/
function createOAuthErrorResponse(error, requestUrl, validated) {
	const headers = {
		...NO_CACHE_HEADERS$1,
		"Content-Type": "application/json",
		...error.headers
	};
	const hasChallenge = Object.keys(headers).some((name) => name.toLowerCase() === "www-authenticate");
	let status = error.statusCode;
	if (error.code === "invalid_token") {
		status = 401;
		if (!hasChallenge) headers["WWW-Authenticate"] = createBearerChallenge(requestUrl, validated, true).headers.get("WWW-Authenticate");
	} else if (error.code === "insufficient_scope") {
		status = 403;
		if (!hasChallenge) {
			const scopes = [...new Set(error.requiredScopes ?? validated.metadata.scopes_supported ?? [])];
			if (scopes.some((scope) => typeof scope !== "string" || !isValidOAuthScopeToken(scope))) return createValidationUnavailableResponse();
			headers["WWW-Authenticate"] = "Bearer realm=\"OAuth\", error=\"insufficient_scope\"" + (scopes.length > 0 ? `, scope="${scopes.join(" ")}"` : "") + `, resource_metadata="${validated.metadataUrl.href}"`;
		}
	}
	return new Response(JSON.stringify({
		error: error.code,
		error_description: error.description
	}), {
		status,
		headers
	});
}
function createValidationUnavailableResponse() {
	return new Response(null, {
		status: 503,
		headers: NO_CACHE_HEADERS$1
	});
}

//#endregion
//#region src/oauth-consent.ts
/**
* Consent and upstream-state primitives for authorization servers that sign users in through a
* third-party OAuth provider (an MCP "proxy" server). They implement the protections the MCP
* 2026-07-28 security best practices require under Confused Deputy → Mitigation:
*
* - consent per client before any redirect to the third party, with CSRF protection and anti-framing
*   headers on the consent page;
* - remembered consent, chosen per call, in a signed `__Host-` cookie bound to the client, its redirect
*   URI and resource (and the user, when the caller knows them), reused only for a subset of the
*   approved scopes;
* - the approved scopes chosen on the consent page, from any the server supports;
* - a random `state` stored server-side only after consent, bound to the browser by a `__Host-` cookie,
*   single-use and short-lived.
*
* A transaction handle is 256 random bits. KV stores the record under the handle's SHA-256, encrypted
* with a key derived from the handle, so KV alone reveals neither the request nor deployer data such as
* a PKCE verifier. Each transaction has its own binding cookie, named after the handle's hash and
* holding an independent 256-bit random secret whose SHA-256 is sealed inside the KV record, so several
* authorizations can be in flight in one browser (two tabs) without replacing each other and knowing
* the handle alone is never enough to compute the cookie value. Single use is `get` then `delete`,
* which KV cannot make atomic: two concurrent requests from the same browser with the same handle
* could both pass; the cookie binding confines that to the browser that started the transaction.
*/
const TRANSACTION_TTL_SECONDS = 600;
/** Default for the provider's `cookiePrefix` option. */
const DEFAULT_COOKIE_PREFIX = "__Host-oauth-";
const DEFAULT_REMEMBER_SECONDS = 720 * 60 * 60;
const MIN_SECRET_LENGTH = 32;
const MAX_APPROVALS_COOKIE_BYTES = 3800;
const TRANSACTION_COOKIE_VALUE = /^[0-9a-f]{64}$/;
const APPROVALS_COOKIE_VALUE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
/** Throws a `TypeError` unless the prefix keeps the `__Host-` guarantees the MCP best practices require. */
function consentCookies(prefix = DEFAULT_COOKIE_PREFIX) {
	if (typeof prefix !== "string" || !prefix.startsWith("__Host-") || !/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(prefix)) throw new TypeError("cookiePrefix must start with \"__Host-\" and contain only cookie-name characters");
	return {
		consent: `${prefix}consent`,
		upstream: `${prefix}upstream`,
		approvals: `${prefix}approvals`
	};
}
function validateRememberConsentOptions(options) {
	if (typeof options !== "object" || options === null) throw new TypeError("remember must be an object with a secret");
	if (typeof options.secret !== "string" || options.secret.length < MIN_SECRET_LENGTH) throw new TypeError(`remember.secret must be a string of at least ${MIN_SECRET_LENGTH} characters`);
	const maxAge = options.maxAgeSeconds;
	if (maxAge !== void 0 && (!Number.isInteger(maxAge) || maxAge <= 0)) throw new TypeError("remember.maxAgeSeconds must be a positive integer");
	if (options.subject !== void 0 && (typeof options.subject !== "string" || options.subject.length === 0)) throw new TypeError("remember.subject must be a non-empty string");
}
/** The facts a consent page must show for a request, given the client `lookupClient()` resolved. */
function describeConsent(client, request, isClientIdMetadataDocument) {
	const redirectHost = new URL(request.redirectUri).hostname || request.redirectUri;
	return {
		clientId: request.clientId,
		clientName: client?.clientName?.trim() ? client.clientName : request.clientId,
		...isClientIdMetadataDocument ? { clientDomain: new URL(request.clientId).hostname } : {},
		...client?.clientUri ? { clientUri: client.clientUri } : {},
		...client?.logoUri ? { logoUri: client.logoUri } : {},
		redirectUri: request.redirectUri,
		redirectHost,
		redirectIsLoopback: isLoopbackHostname(redirectHost),
		scope: [...request.scope]
	};
}
/** Start a consent transaction for an authorization request that must be shown to the user. */
async function beginConsent(kv, cookies, request) {
	const { handle, hash, binding } = await createTransaction(kv, {
		kind: "consent",
		request
	});
	return {
		handle,
		headers: new Headers({
			"Set-Cookie": bindingCookie(transactionCookieName(cookies.consent, hash), binding, TRANSACTION_TTL_SECONDS),
			"Cache-Control": "no-store",
			"Content-Security-Policy": "frame-ancestors 'none'",
			"X-Frame-Options": "DENY"
		})
	};
}
/**
* Consume a consent transaction the user approved. `scope`, when given, replaces the requested
* scopes: the page may narrow them or offer more, but each must be one the server supports
* (`supportedScopes`, from `scopesSupported`). `remember` stores the approval in a signed cookie.
*/
async function approveConsent(kv, cookies, supportedScopes, request, handle, options = {}) {
	if (options.remember !== void 0) validateRememberConsentOptions(options.remember);
	const transaction = await openTransaction(kv, request, cookies.consent, handle, "consent");
	let approved = transaction.record.request;
	if (options.scope !== void 0) {
		const supported = supportedScopes ? new Set(supportedScopes) : void 0;
		const valid = (scope) => typeof scope === "string" && isValidOAuthScopeToken(scope) && (!supported || supported.has(scope));
		if (!Array.isArray(options.scope) || !options.scope.every(valid)) throw new AuthorizationError("invalid_scope", { description: "Approved scopes must be ones this server supports" });
		approved = {
			...approved,
			scope: [...new Set(options.scope)]
		};
	}
	await transaction.consume();
	const headers = new Headers({ "Cache-Control": "no-store" });
	headers.append("Set-Cookie", clearCookie(transaction.cookieName));
	if (options.remember) headers.append("Set-Cookie", await rememberApproval(cookies, request, approved, options.remember));
	return {
		request: approved,
		headers
	};
}
/**
* Consume a consent transaction the user declined, and build the OAuth error redirect back to the
* client: `error=access_denied`, the client's `state`, and `iss`. The redirect URI comes from the
* stored request, which `parseAuthRequest()` validated, never from the form.
*/
async function denyConsent(kv, cookies, request, handle, options = {}) {
	const transaction = await openTransaction(kv, request, cookies.consent, handle, "consent");
	await transaction.consume();
	const record = transaction.record;
	const redirectTo = authorizationErrorRedirect(record.request, "access_denied", options.description);
	const headers = new Headers({
		"Cache-Control": "no-store",
		Location: redirectTo
	});
	headers.append("Set-Cookie", clearCookie(transaction.cookieName));
	return {
		request: record.request,
		redirectTo,
		headers
	};
}
/** Whether a remembered approval covers this request: same client, redirect URI and resource, subset of scopes. */
async function isConsentRemembered(cookies, request, authRequest, remember) {
	validateRememberConsentOptions(remember);
	const approvals = await readApprovals(cookies, request, remember.secret);
	const key = await approvalKey(authRequest, remember.subject);
	const now = Math.floor(Date.now() / 1e3);
	const approval = approvals.find((entry) => entry.k === key && entry.e > now);
	if (!approval) return false;
	const approvedScopes = new Set(approval.s);
	return authRequest.scope.every((scope) => approvedScopes.has(scope));
}
/**
* Save an approved authorization request before redirecting to the third-party provider, and get
* the `state` to send it. Call only after consent. Pass `headers` to add the binding cookie to
* headers you are already sending, such as `approveConsent()`'s.
*/
async function beginUpstream(kv, cookies, request, options = {}) {
	const { handle, hash, binding } = await createTransaction(kv, {
		kind: "upstream",
		request,
		data: options.data
	});
	const headers = options.headers ?? new Headers();
	headers.append("Set-Cookie", bindingCookie(transactionCookieName(cookies.upstream, hash), binding, TRANSACTION_TTL_SECONDS));
	headers.set("Cache-Control", "no-store");
	return {
		state: handle,
		headers
	};
}
/** Recover the authorization request at the third-party provider's callback, from its `state` parameter. */
async function finishUpstream(kv, cookies, request) {
	const state = new URL(request.url).searchParams.get("state");
	if (!state) throw new AuthorizationError("invalid_request", { description: "Missing state parameter" });
	const transaction = await openTransaction(kv, request, cookies.upstream, state, "upstream");
	await transaction.consume();
	const headers = new Headers({ "Cache-Control": "no-store" });
	headers.append("Set-Cookie", clearCookie(transaction.cookieName));
	return {
		request: transaction.record.request,
		data: transaction.record.data,
		headers
	};
}
async function createTransaction(kv, record) {
	const handle = base64url(crypto.getRandomValues(new Uint8Array(32)));
	const hash = await sha256Hex(handle);
	const binding = toHex(crypto.getRandomValues(new Uint8Array(32)));
	const bindingHash = await sha256Hex(binding);
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const storedRecord = {
		...record,
		bindingHash
	};
	const sealed = await crypto.subtle.encrypt({
		name: "AES-GCM",
		iv
	}, await transactionKey(handle), new TextEncoder().encode(JSON.stringify(storedRecord)));
	await kv.put(`transaction:${hash}`, `${base64url(iv)}.${base64url(new Uint8Array(sealed))}`, { expirationTtl: TRANSACTION_TTL_SECONDS });
	return {
		handle,
		hash,
		binding
	};
}
async function openTransaction(kv, request, cookieBase, handle, kind) {
	if (typeof handle !== "string" || handle.length === 0) throw new AuthorizationError("invalid_request", { description: "Missing transaction handle" });
	const hash = await sha256Hex(handle);
	const cookieName = transactionCookieName(cookieBase, hash);
	const bound = readCookie(request, cookieName, TRANSACTION_COOKIE_VALUE);
	if (!bound) throw new AuthorizationError("invalid_request", { description: "This authorization was not started in this browser; start again" });
	const key = `transaction:${hash}`;
	const expired = new AuthorizationError("invalid_request", { description: "This authorization expired or was already used; start again" });
	const stored = await kv.get(key);
	if (!stored) throw expired;
	let record;
	try {
		const [iv, sealed] = stored.split(".");
		const plain = await crypto.subtle.decrypt({
			name: "AES-GCM",
			iv: fromBase64url(iv)
		}, await transactionKey(handle), fromBase64url(sealed));
		record = JSON.parse(new TextDecoder().decode(plain));
	} catch {
		throw expired;
	}
	if (record.kind !== kind || typeof record.bindingHash !== "string") throw expired;
	const boundHash = await sha256Hex(bound);
	if (!timingSafeEqual(record.bindingHash, boundHash)) throw new AuthorizationError("invalid_request", { description: "This authorization belongs to a different browser session; start again" });
	return {
		record,
		cookieName,
		consume: () => kv.delete(key)
	};
}
/** Only the holder of the handle can decrypt its record; KV keeps the hash, not the handle. */
async function transactionKey(handle) {
	const material = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`oauth-transaction-key:${handle}`));
	return crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt", "decrypt"]);
}
/** One binding cookie per transaction, so concurrent authorizations in one browser don't collide. */
function transactionCookieName(base, hash) {
	return `${base}-${hash.slice(0, 16)}`;
}
async function rememberApproval(cookies, request, approved, remember) {
	const maxAge = remember.maxAgeSeconds ?? DEFAULT_REMEMBER_SECONDS;
	const now = Math.floor(Date.now() / 1e3);
	const key = await approvalKey(approved, remember.subject);
	const approvals = (await readApprovals(cookies, request, remember.secret)).filter((entry) => entry.e > now && entry.k !== key);
	approvals.push({
		k: key,
		s: approved.scope,
		e: now + maxAge
	});
	let value = await signApprovals(approvals, remember.secret);
	while (value.length > MAX_APPROVALS_COOKIE_BYTES && approvals.length > 1) {
		approvals.shift();
		value = await signApprovals(approvals, remember.secret);
	}
	const cookieMaxAge = Math.max(...approvals.map((entry) => entry.e)) - now;
	return `${cookies.approvals}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${cookieMaxAge}`;
}
async function readApprovals(cookies, request, secret) {
	const value = readCookie(request, cookies.approvals, APPROVALS_COOKIE_VALUE);
	if (!value) return [];
	const [payload, signature] = value.split(".");
	if (!payload || !signature) return [];
	const key = await hmacKey(secret);
	let valid = false;
	try {
		valid = await crypto.subtle.verify("HMAC", key, fromBase64url(signature), new TextEncoder().encode(payload));
	} catch {
		return [];
	}
	if (!valid) return [];
	try {
		const parsed = JSON.parse(new TextDecoder().decode(fromBase64url(payload)));
		return Array.isArray(parsed) ? parsed.filter(isApproval) : [];
	} catch {
		return [];
	}
}
async function signApprovals(approvals, secret) {
	const payload = base64url(new TextEncoder().encode(JSON.stringify(approvals)));
	const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(payload));
	return `${payload}.${base64url(new Uint8Array(signature))}`;
}
function isApproval(value) {
	if (!value || typeof value !== "object") return false;
	const entry = value;
	return typeof entry.k === "string" && typeof entry.e === "number" && Array.isArray(entry.s) && entry.s.every((scope) => typeof scope === "string");
}
/** Approval is bound to the client, where its tokens go, which resource they are for, and the user if known. */
async function approvalKey(request, subject) {
	const material = JSON.stringify([
		request.clientId,
		request.redirectUri,
		request.resource ?? null,
		subject ?? null
	]);
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(material));
	return base64url(new Uint8Array(digest));
}
function hmacKey(secret) {
	return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), {
		name: "HMAC",
		hash: "SHA-256"
	}, false, ["sign", "verify"]);
}
function bindingCookie(name, value, maxAge) {
	return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}
function clearCookie(name) {
	return `${name}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;
}
function trimLeadingAsciiOws(value) {
	let start = 0;
	while (start < value.length && (value.charCodeAt(start) === 32 || value.charCodeAt(start) === 9)) start++;
	return start === 0 ? value : value.slice(start);
}
function trimTrailingAsciiOws(value) {
	let end = value.length;
	while (end > 0 && (value.charCodeAt(end - 1) === 32 || value.charCodeAt(end - 1) === 9)) end--;
	return end === value.length ? value : value.slice(0, end);
}
function readCookie(request, name, valid) {
	const header = request.headers.get("Cookie");
	if (!header) return void 0;
	let found;
	for (const part of header.split(";")) {
		const separator = part.indexOf("=");
		if (separator === -1) continue;
		if (trimLeadingAsciiOws(part.slice(0, separator)) !== name) continue;
		if (found !== void 0) return void 0;
		const value = trimTrailingAsciiOws(part.slice(separator + 1));
		if (!valid.test(value)) return void 0;
		found = value;
	}
	return found;
}
function toHex(bytes) {
	return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(value) {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
	return toHex(new Uint8Array(digest));
}
function timingSafeEqual(a, b) {
	if (a.length !== b.length) return false;
	let difference = 0;
	for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
	return difference === 0;
}
function base64url(bytes) {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64url(value) {
	const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
	const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
	return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

//#endregion
//#region src/oauth-provider.ts
const PROTECTED_RESOURCE_WELL_KNOWN_PREFIX = "/.well-known/oauth-protected-resource";
const NO_CACHE_HEADERS = {
	"Cache-Control": "no-store",
	Pragma: "no-cache"
};
const BASIC_AUTH_CHALLENGE = "Basic realm=\"OAuth\"";
if (!(typeof Cloudflare !== "undefined" && Cloudflare.compatibilityFlags?.global_fetch_strictly_public === true)) console.warn("CIMD (Client ID Metadata Document) is disabled: add '\"compatibility_flags\": [\"global_fetch_strictly_public\"]' to your wrangler.jsonc to enable. See: https://developers.cloudflare.com/workers/configuration/compatibility-flags/#global-fetch-strictly-public");
/**
* Enum representing the type of handler (ExportedHandler or WorkerEntrypoint)
*/
var HandlerType = /* @__PURE__ */ function(HandlerType$1) {
	HandlerType$1[HandlerType$1["EXPORTED_HANDLER"] = 0] = "EXPORTED_HANDLER";
	HandlerType$1[HandlerType$1["WORKER_ENTRYPOINT"] = 1] = "WORKER_ENTRYPOINT";
	return HandlerType$1;
}(HandlerType || {});
/**
* Enum representing OAuth grant types
*/
let GrantType = /* @__PURE__ */ function(GrantType$1) {
	GrantType$1["AUTHORIZATION_CODE"] = "authorization_code";
	GrantType$1["REFRESH_TOKEN"] = "refresh_token";
	GrantType$1["TOKEN_EXCHANGE"] = "urn:ietf:params:oauth:grant-type:token-exchange";
	GrantType$1["JWT_BEARER"] = "urn:ietf:params:oauth:grant-type:jwt-bearer";
	return GrantType$1;
}({});
/** Where the split server's endpoints are unless configured otherwise, under the issuer. */
const DEFAULT_AUTHORIZE_PATH = "/authorize";
const DEFAULT_TOKEN_PATH = "/oauth/token";
function toPublicClientInfo(client) {
	const { authMethodExplicit: _explicit, registrationExpiresAt: _expiry, tokenEndpointAuthMethods: _methods, clientAssertionKeys: _keys, ...publicClient } = client;
	return publicClient;
}
/** Token endpoint parameters that carry client authentication (RFC 6749 §2.3, RFC 7521 §4.2). */
const CLIENT_AUTHENTICATION_PARAMETERS = new Set([
	"client_id",
	"client_secret",
	"client_assertion",
	"client_assertion_type"
]);
function isClientAuthMethodAllowed(client, presentedMethod, isClientMetadataDocument) {
	if (presentedMethod === client.tokenEndpointAuthMethod) return true;
	if (isClientMetadataDocument && client.tokenEndpointAuthMethods?.includes(presentedMethod)) return true;
	const isSecretMethod = (method) => method === "client_secret_basic" || method === "client_secret_post";
	return !isClientMetadataDocument && client.authMethodExplicit === void 0 && isSecretMethod(client.tokenEndpointAuthMethod) && isSecretMethod(presentedMethod);
}
/**
* OAuth 2.0 Provider implementation for Cloudflare Workers
* Implements authorization code flow with support for refresh tokens
* and dynamic client registration.
*/
var OAuthProvider = class {
	#impl;
	/**
	* Creates a new OAuth provider instance
	* @param options - Configuration options for the provider
	*/
	constructor(options) {
		this.#impl = new OAuthProviderImpl(options);
	}
	/**
	* Main fetch handler for the Worker
	* Routes requests to the appropriate handler based on the URL
	* @param request - The HTTP request
	* @param env - Cloudflare Worker environment variables
	* @param ctx - Cloudflare Worker execution context
	* @returns A Promise resolving to an HTTP Response
	*/
	fetch(request, env, ctx) {
		return this.#impl.fetch(request, env, ctx);
	}
	/**
	* Purges expired and orphaned data from the KV namespace.
	* Can be called directly from a scheduled handler without needing a request context.
	*
	* @param env - Cloudflare Worker environment variables (must include OAUTH_KV binding)
	* @param options - Optional configuration for batch size and which purge types to enable
	* @returns Statistics about what was checked and purged
	*/
	purgeExpiredData(env, options) {
		return this.#impl.createOAuthHelpers(env).purgeExpiredData(options);
	}
};
/**
* The authorization-server role on its own. It serves discovery, token, revocation and
* registration endpoints from `fetch()`, exposes the interactive authorization flow through
* `getOAuthApi()`, and validates its access tokens for any declared resource through
* `validateToken()`. Resources are hosted, in this Worker or another, by
* `OAuthResourceServer`, whose `validateToken` points back here.
*/
var OAuthAuthorizationServer = class {
	#impl;
	constructor(options) {
		const { issuer, resources, defaultResource, legacyGrantResource, authorizeEndpoint, tokenEndpoint, clientRegistrationEndpoint, ...commonOptions } = options;
		this.#impl = new OAuthProviderImpl({
			...commonOptions,
			authorizationServer: {
				issuer,
				resources,
				authorizeEndpoint,
				tokenEndpoint,
				clientRegistrationEndpoint,
				defaultResource,
				legacyGrantResource
			}
		});
	}
	/**
	* Validate an access token for one declared resource: the token's KV record is loaded, its
	* audience checked against `resource`, and its props decrypted. Resolves `null` for a token
	* that is not valid for that resource, and rejects for a resource this server does not
	* declare.
	*
	* This is what a resource server calls, whether it shares this Worker or reaches it over a
	* Service Binding. For the latter, expose it from a `WorkerEntrypoint`:
	*
	* ```ts
	* export default class AuthServer extends WorkerEntrypoint<Env> {
	*   fetch(request: Request) {
	*     return authorizationServer.fetch(request, this.env, this.ctx);
	*   }
	*   validateToken(resource: string, token: string) {
	*     return authorizationServer.validateToken(resource, token, this.env);
	*   }
	* }
	* ```
	*/
	validateToken(resource, token, env) {
		return this.#impl.validateAccessToken(token, resource, env);
	}
	/** Serve protocol-owned authorization-server endpoints, excluding the application authorization UI. */
	fetch(request, env, ctx) {
		return this.#impl.fetchAuthorizationServer(request, env, ctx);
	}
	/** Obtain helpers for scheduled jobs or custom code outside a fetch dispatch. */
	getOAuthApi(env) {
		return this.#impl.createOAuthHelpers(env);
	}
	purgeExpiredData(env, options) {
		return this.#impl.createOAuthHelpers(env).purgeExpiredData(options);
	}
};
/**
* Gets OAuthHelpers for the given environment
* @param options - Configuration options for the OAuth provider
* @param env - Cloudflare Worker environment variables
* @returns An instance of OAuthHelpers
*/
function getOAuthApi(options, env) {
	return new OAuthProviderImpl(options).createOAuthHelpers(env);
}
/**
* Implementation class backing OAuthProvider.
*
* We use a PImpl pattern in `OAuthProvider` to make sure we don't inadvertently export any private
* methods over RPC. Unfortunately, declaring a method "private" in TypeScript is merely a type
* annotation, and does not actually prevent the method from being called from outside the class,
* including over RPC.
*/
var OAuthProviderImpl = class {
	/**
	* Creates a new OAuth provider instance
	* @param options - Configuration options for the provider
	*/
	constructor(options) {
		this.errorResponses = /* @__PURE__ */ new WeakSet();
		this.typedApiHandlers = [];
		this.typedDefaultHandler = "authorizationServer" in options ? void 0 : this.validateHandler(options.defaultHandler, "defaultHandler");
		const roleBased = "authorizationServer" in options;
		if (!roleBased && "resourceMatchOriginOnly" in options) throw new TypeError("resourceMatchOriginOnly was removed in 1.0. Configure resourceMetadata.resource; audiences are compared exactly against that canonical resource. See the migration guide.");
		let normalizedOptions;
		let configuredResourceServers;
		if (roleBased) {
			const { authorizationServer: authorizationServer$1, ...commonOptions } = options;
			this.validateAuthorizationServerIssuer(authorizationServer$1.issuer);
			this.explicitIssuer = authorizationServer$1.issuer;
			const issuerBase = authorizationServer$1.issuer.replace(/\/+$/, "");
			normalizedOptions = {
				...commonOptions,
				authorizeEndpoint: authorizationServer$1.authorizeEndpoint ?? `${issuerBase}${DEFAULT_AUTHORIZE_PATH}`,
				tokenEndpoint: authorizationServer$1.tokenEndpoint ?? `${issuerBase}${DEFAULT_TOKEN_PATH}`,
				clientRegistrationEndpoint: authorizationServer$1.clientRegistrationEndpoint
			};
			const declared = authorizationServer$1.resources;
			if (!Array.isArray(declared) || declared.length === 0 || declared.some((value) => typeof value !== "string")) throw new TypeError("resources must list at least one canonical protected resource identifier");
			const duplicate = declared.find((resource, index) => declared.slice(0, index).some((earlier) => isExactResource(earlier, resource)));
			if (duplicate !== void 0) throw new TypeError(`resources must be unique; duplicate ${duplicate}`);
			configuredResourceServers = declared.map((resource) => ({ resourceMetadata: { resource } }));
		} else {
			this.explicitIssuer = void 0;
			normalizedOptions = options;
			configuredResourceServers = [{
				resourceMetadata: withRequiredScopes(options.resourceMetadata, options.requiredScopes),
				resolveExternalToken: options.resolveExternalToken
			}];
		}
		this.options = {
			accessTokenTTL: DEFAULT_ACCESS_TOKEN_TTL,
			refreshTokenTTL: DEFAULT_REFRESH_TOKEN_TTL,
			clientRegistrationTTL: DEFAULT_CLIENT_REGISTRATION_TTL,
			onError: ({ status, code, description }) => console.warn(`OAuth error response: ${status} ${code} - ${description}`),
			...normalizedOptions
		};
		this.validateEndpoint(this.options.authorizeEndpoint, "authorizeEndpoint");
		this.validateEndpoint(this.options.tokenEndpoint, "tokenEndpoint");
		this.consentCookies = consentCookies(this.options.cookiePrefix);
		if (this.options.clientRegistrationEndpoint) this.validateEndpoint(this.options.clientRegistrationEndpoint, "clientRegistrationEndpoint");
		if (roleBased) this.validateAuthorizationServerRouteIsolation();
		this.resourceServers = configuredResourceServers.map(({ resourceMetadata, resolveExternalToken }) => {
			const metadata = this.snapshotResourceMetadata(resourceMetadata);
			this.validateResourceMetadataOptions(metadata);
			return {
				resourceMetadata: metadata,
				resolveExternalToken
			};
		});
		for (const [index, server] of this.resourceServers.entries()) if (this.resourceServers.slice(0, index).some((other) => isExactResource(other.resourceMetadata.resource, server.resourceMetadata.resource))) throw new TypeError(`resources must be unique; duplicate ${server.resourceMetadata.resource}`);
		if (!roleBased) {
			const legacyOptions = options;
			const hasSingleHandlerConfig = !!(legacyOptions.apiRoute && legacyOptions.apiHandler);
			const hasMultiHandlerConfig = !!legacyOptions.apiHandlers;
			if (hasSingleHandlerConfig && hasMultiHandlerConfig) throw new TypeError("Cannot use both apiRoute/apiHandler and apiHandlers. Use either apiRoute + apiHandler OR apiHandlers, not both.");
			if (!hasSingleHandlerConfig && !hasMultiHandlerConfig) throw new TypeError("Must provide either apiRoute + apiHandler OR apiHandlers. No API route configuration provided.");
			const resourceServer = this.resourceServers[0];
			if (hasSingleHandlerConfig) {
				const handler = this.validateHandler(legacyOptions.apiHandler, "apiHandler");
				(Array.isArray(legacyOptions.apiRoute) ? legacyOptions.apiRoute : [legacyOptions.apiRoute]).forEach((route, index) => {
					this.validateEndpoint(route, Array.isArray(legacyOptions.apiRoute) ? `apiRoute[${index}]` : "apiRoute");
					this.typedApiHandlers.push({
						route,
						handler,
						resourceServer
					});
				});
			} else for (const [route, rawHandler] of Object.entries(legacyOptions.apiHandlers)) {
				this.validateEndpoint(route, `apiHandlers key: ${route}`);
				const handler = this.validateHandler(rawHandler, `apiHandlers[${route}]`);
				this.typedApiHandlers.push({
					route,
					handler,
					resourceServer
				});
			}
			for (const { route } of this.typedApiHandlers) this.assertRouteCoveredByResource(route, resourceServer.resourceMetadata.resource);
		}
		const resources = this.resourceServers.map((server) => server.resourceMetadata.resource);
		const soleResource = resources.length === 1 ? resources[0] : void 0;
		const authorizationServer = roleBased ? options.authorizationServer : void 0;
		this.configuredDefaultAuthorizationResource = authorizationServer?.defaultResource ?? soleResource;
		this.configuredLegacyGrantResource = authorizationServer?.legacyGrantResource ?? soleResource;
		if (roleBased) {
			this.getDefaultAuthorizationResource();
			this.getLegacyGrantResource();
		}
		if (!isValidAccessTokenTTL(this.options.accessTokenTTL)) throw new TypeError(`accessTokenTTL must be an integer of at least ${KV_MIN_EXPIRATION_TTL_SECONDS} seconds (Cloudflare KV's minimum expiration window).`);
		if (this.options.refreshTokenIdleTTL !== void 0 && !isValidAccessTokenTTL(this.options.refreshTokenIdleTTL)) throw new TypeError(`refreshTokenIdleTTL must be an integer of at least ${KV_MIN_EXPIRATION_TTL_SECONDS} seconds (Cloudflare KV's minimum expiration window).`);
		if (this.options.allowPlainPKCE) throw new TypeError("allowPlainPKCE has been removed: MCP and OAuth 2.1 clients use S256 PKCE.");
		if (this.options.allowImplicitFlow) throw new TypeError("allowImplicitFlow has been removed: OAuth 2.1 and MCP use the authorization code flow with PKCE.");
		if (this.options.refreshTokenTTL !== void 0 && !isValidRefreshTokenTTL(this.options.refreshTokenTTL)) throw new TypeError(`refreshTokenTTL must be 0 (no refresh tokens), undefined (no expiry), or an integer of at least ${KV_MIN_EXPIRATION_TTL_SECONDS} seconds (Cloudflare KV's minimum expiration window).`);
		if (this.options.clientRegistrationTTL !== void 0 && !isValidAccessTokenTTL(this.options.clientRegistrationTTL)) throw new TypeError(`clientRegistrationTTL must be undefined (no expiry) or an integer of at least ${KV_MIN_EXPIRATION_TTL_SECONDS} seconds (Cloudflare KV's minimum expiration window).`);
		const cimdFallback = this.options.clientIdMetadataDocumentFallback;
		const cimdFallbackOptions = typeof cimdFallback === "object" ? cimdFallback : {};
		if (cimdFallbackOptions.maxAgeSeconds !== void 0 && !isValidAccessTokenTTL(cimdFallbackOptions.maxAgeSeconds)) throw new TypeError(`clientIdMetadataDocumentFallback.maxAgeSeconds must be an integer of at least ${KV_MIN_EXPIRATION_TTL_SECONDS} seconds (Cloudflare KV's minimum expiration window).`);
		if (cimdFallbackOptions.eligible !== void 0 && typeof cimdFallbackOptions.eligible !== "function") throw new TypeError("clientIdMetadataDocumentFallback.eligible must be a function");
		this.serverCapabilities = buildOAuthServerCapabilities({
			allowTokenExchangeGrant: !!this.options.allowTokenExchangeGrant,
			enterpriseManagedAuthorization: !!this.options.enterpriseManagedAuthorization,
			allowPrivateUseRedirectUris: this.options.allowPrivateUseRedirectUris === true
		});
		validateAuthorizationServerScopes(this.options.scopesSupported);
		this.validateEmaOptions(this.options.enterpriseManagedAuthorization);
		if (this.options.enterpriseManagedAuthorization) {
			this.jwksProvider = createDefaultJwksProvider({
				cacheTtlSeconds: this.options.enterpriseManagedAuthorization.jwksCacheTtlSeconds,
				maxEntries: EMA_JWKS_CACHE_MAX_ENTRIES
			});
			const replayStore = this.options.enterpriseManagedAuthorization.replayStore;
			this.jtiStore = replayStore ? { async markUsed({ issuer, jti, exp, env }) {
				return await replayStore.markUsed({
					issuer,
					jti,
					expiresAt: exp,
					env
				}) === true ? ok(void 0) : err({
					reason: "replayed",
					jti
				});
			} } : createKvJtiStore();
		}
		if (this.options.clientIdMetadataDocumentEnabled) this.clientAssertionVerifier = createClientAssertionVerifier();
	}
	/**
	* Validates that an endpoint is either an absolute path or a full URL
	* @param endpoint - The endpoint to validate
	* @param name - The name of the endpoint property for error messages
	* @throws TypeError if the endpoint is invalid
	*/
	validateEndpoint(endpoint, name) {
		if (this.isPath(endpoint)) {
			if (!endpoint.startsWith("/")) throw new TypeError(`${name} path must be an absolute path starting with /`);
			if (this.explicitIssuer && new URL(endpoint, new URL(this.explicitIssuer).origin).hash) throw new TypeError(`${name} must not contain a fragment`);
		} else {
			let parsed;
			try {
				parsed = new URL(endpoint);
			} catch (e) {
				throw new TypeError(`${name} must be either an absolute path starting with / or a valid URL`);
			}
			if (this.explicitIssuer && (!hasAcceptedCanonicalScheme(parsed) || parsed.username || parsed.password || parsed.hash)) throw new TypeError(`${name} must be an absolute HTTPS URL without userinfo or a fragment (http is accepted only on a loopback host)`);
		}
	}
	/** Validate the explicit issuer used to host-gate the role-based AS. */
	validateAuthorizationServerIssuer(issuer) {
		let parsed;
		try {
			parsed = new URL(issuer);
		} catch {
			throw new TypeError("authorizationServer.issuer must be a canonical absolute HTTPS URL");
		}
		if (!validateResourceUri(issuer) || !hasAcceptedCanonicalScheme(parsed) || parsed.username || parsed.password || parsed.search || parsed.hash || foldResourceSchemeAndHost(issuer) !== issuer || parsed.href !== issuer && parsed.origin !== issuer) throw new TypeError("authorizationServer.issuer must be a canonical absolute HTTPS URL (http is accepted only on a loopback host)");
	}
	/**
	* Reject an endpoint another would claim, so it could never be reached. fetch() tries metadata,
	* then token, then registration; the application routes the authorization endpoint. Each check
	* asks the predicate fetch() dispatches on, so it agrees with routing (metadata ignores the
	* query, for one).
	*/
	validateAuthorizationServerRouteIsolation() {
		const issuerUrl = new URL(this.explicitIssuer);
		const tokenUrl = new URL(this.getFullEndpointUrl(this.options.tokenEndpoint, issuerUrl));
		if (this.isAuthorizationServerMetadataRequest(tokenUrl)) throw new TypeError("tokenEndpoint must not collide with the authorization server metadata endpoint");
		const authorizeUrl = new URL(this.getFullEndpointUrl(this.options.authorizeEndpoint, issuerUrl));
		if (this.isAuthorizationServerMetadataRequest(authorizeUrl)) throw new TypeError("authorizeEndpoint must not collide with the authorization server metadata endpoint");
		if (this.isTokenEndpoint(authorizeUrl)) throw new TypeError("authorizeEndpoint must not collide with tokenEndpoint");
		if (!this.options.clientRegistrationEndpoint) return;
		if (this.isClientRegistrationEndpoint(authorizeUrl)) throw new TypeError("authorizeEndpoint must not collide with clientRegistrationEndpoint");
		const registrationUrl = new URL(this.getFullEndpointUrl(this.options.clientRegistrationEndpoint, issuerUrl));
		if (this.isTokenEndpoint(registrationUrl)) throw new TypeError("clientRegistrationEndpoint must not collide with tokenEndpoint");
		if (this.isAuthorizationServerMetadataRequest(registrationUrl)) throw new TypeError("clientRegistrationEndpoint must not collide with the authorization server metadata endpoint");
	}
	/**
	* A protected route must be the canonical resource path or a path-boundary descendant of
	* it. Anything else can never validate a token, because every token is bound to the
	* canonical resource, so it would be a permanently 401 zone.
	*/
	assertRouteCoveredByResource(route, resource) {
		const resourceUrl = new URL(resource);
		let routePath;
		if (this.isPath(route)) routePath = route.split("?")[0];
		else {
			const routeUrl = new URL(route);
			if (routeUrl.origin !== resourceUrl.origin) throw new TypeError(`API route ${route} is not covered by resourceMetadata.resource ${resource}. An absolute protected route must be on the resource's origin.`);
			for (const [name, value] of resourceUrl.searchParams) {
				const routeValues = routeUrl.searchParams.getAll(name);
				if (routeValues.length > 0 && !routeValues.includes(value)) throw new TypeError(`API route ${route} is not covered by resourceMetadata.resource ${resource}. An absolute protected route must carry the resource's query parameters.`);
			}
			routePath = routeUrl.pathname;
		}
		if (isPathDescendant(routePath, resourceUrl.pathname)) return;
		throw new TypeError(`API route ${route} is not covered by resourceMetadata.resource ${resource}. Protected routes must be the canonical resource path or a descendant of it; use ${resourceUrl.origin} as the resource to cover every path on that origin.`);
	}
	/** Resolve a configured policy value to the registry's canonical spelling. */
	resolveConfiguredResourceDefault(resource, name) {
		if (resource === void 0) return void 0;
		const configured = this.findConfiguredResource(resource);
		if (!configured) throw new TypeError(`${name} must name one of the configured protected resources`);
		return configured;
	}
	getDefaultAuthorizationResource() {
		const sole = this.resourceServers.length === 1 ? this.resourceServers[0].resourceMetadata.resource : void 0;
		return this.resolveConfiguredResourceDefault(this.configuredDefaultAuthorizationResource ?? sole, "defaultResource");
	}
	getLegacyGrantResource() {
		const sole = this.resourceServers.length === 1 ? this.resourceServers[0].resourceMetadata.resource : void 0;
		return this.resolveConfiguredResourceDefault(this.configuredLegacyGrantResource ?? sole, "legacyGrantResource");
	}
	/**
	* The audience a stored access token is treated as bound to.
	*
	* A token issued before resource binding has no stored audience. It keeps
	* working at the server-selected migration resource (the sole resource, or
	* `legacyGrantResource` in a multi-resource deployment) until it expires;
	* refresh binds its grant and returns a bound replacement. The client never
	* chooses this destination. Without a migration resource the token is
	* treated as unbound and rejected.
	*
	* The destination is deployment policy, not an issuance-time claim: changing
	* `legacyGrantResource` re-targets every surviving unbound token and grant.
	* Keep it fixed for the length of the migration window.
	*/
	resolveStoredTokenAudience(audience) {
		return audience === void 0 ? this.getLegacyGrantResource() : audience;
	}
	/**
	* Validates that a handler is either an ExportedHandler or a class extending WorkerEntrypoint
	* @param handler - The handler to validate
	* @param name - The name of the handler property for error messages
	* @returns The type of the handler (EXPORTED_HANDLER or WORKER_ENTRYPOINT)
	* @throws TypeError if the handler is invalid
	*/
	validateHandler(handler, name) {
		if (typeof handler === "object" && handler !== null && typeof handler.fetch === "function") return {
			type: HandlerType.EXPORTED_HANDLER,
			handler
		};
		if (typeof handler === "function" && handler.prototype instanceof WorkerEntrypoint) return {
			type: HandlerType.WORKER_ENTRYPOINT,
			handler
		};
		throw new TypeError(`${name} must be either an ExportedHandler object with a fetch method or a class extending WorkerEntrypoint`);
	}
	/** Snapshot caller-owned metadata so later mutation cannot change routing or policy. */
	snapshotResourceMetadata(metadata) {
		return {
			...metadata,
			...metadata?.authorization_servers ? { authorization_servers: [...metadata.authorization_servers] } : {},
			...metadata?.scopes_supported ? { scopes_supported: [...metadata.scopes_supported] } : {},
			...metadata?.bearer_methods_supported ? { bearer_methods_supported: [...metadata.bearer_methods_supported] } : {}
		};
	}
	/** Validate configured RFC 9728 protected resource metadata. */
	validateResourceMetadataOptions(options) {
		if (!options || !validateResourceUri(options.resource) || !hasAcceptedCanonicalScheme(new URL(options.resource))) throw new TypeError("resourceMetadata.resource is required and must be an absolute HTTPS URI without a fragment (http is accepted only on a loopback host)");
		if (foldResourceSchemeAndHost(options.resource) !== options.resource) throw new TypeError("resourceMetadata.resource must use a lowercase scheme and lowercase host");
		const parsedResource = new URL(options.resource);
		if (parsedResource.username || parsedResource.password || parsedResource.href !== options.resource && parsedResource.origin !== options.resource) throw new TypeError("resourceMetadata.resource must use canonical URL serialization without userinfo, a default port, or dot segments");
		if (parsedResource.pathname === PROTECTED_RESOURCE_WELL_KNOWN_PREFIX || parsedResource.pathname.startsWith(`${PROTECTED_RESOURCE_WELL_KNOWN_PREFIX}/`)) throw new TypeError(`resourceMetadata.resource must not be inside the ${PROTECTED_RESOURCE_WELL_KNOWN_PREFIX} namespace`);
		if (options.authorization_servers !== void 0) {
			if (options.authorization_servers.length === 0) throw new TypeError("resourceMetadata.authorization_servers must contain at least one issuer");
			for (const issuer of options.authorization_servers) {
				let parsed;
				try {
					parsed = new URL(issuer);
				} catch {
					throw new TypeError("resourceMetadata.authorization_servers must contain valid HTTPS issuer URLs");
				}
				if (!validateResourceUri(issuer) || !hasAcceptedCanonicalScheme(parsed) || parsed.username || parsed.password || foldResourceSchemeAndHost(issuer) !== issuer || parsed.href !== issuer && parsed.origin !== issuer || issuer.includes("?") || issuer.includes("#")) throw new TypeError("resourceMetadata.authorization_servers must contain valid HTTPS issuer URLs (http is accepted only on a loopback host)");
			}
		}
		if (options.scopes_supported?.some((scope) => !isValidOAuthScopeToken(scope))) throw new TypeError("requiredScopes (or the deprecated resourceMetadata.scopes_supported) must contain valid OAuth scope tokens");
		if (options.bearer_methods_supported?.some((method) => method !== "header")) throw new TypeError("resourceMetadata.bearer_methods_supported only supports 'header'");
	}
	/**
	* Validates MCP Enterprise-Managed Authorization configuration at construction time.
	*
	* Presence of `enterpriseManagedAuthorization` on options enables the feature —
	* there is no separate `enabled` flag (which would silently disable EMA when
	* forgotten). Configuration is checked structurally; runtime concerns
	* (JWKS reachability etc.) are checked when assertions arrive.
	*/
	validateEmaOptions(options) {
		if (!options) return;
		if (typeof options.trustedIssuers !== "function") throw new TypeError("enterpriseManagedAuthorization.trustedIssuers must be a resolver function: (input) => EmaTrustedIssuer | null");
		if (typeof options.mapClaims !== "function") throw new TypeError("enterpriseManagedAuthorization.mapClaims must be a function");
		if (options.onTokenIssued !== void 0 && typeof options.onTokenIssued !== "function") throw new TypeError("enterpriseManagedAuthorization.onTokenIssued must be a function");
		if (options.replayStore !== void 0 && (typeof options.replayStore !== "object" || options.replayStore === null || typeof options.replayStore.markUsed !== "function")) throw new TypeError("enterpriseManagedAuthorization.replayStore must be an object with a markUsed function");
		if (options.jwksCacheTtlSeconds !== void 0 && options.jwksCacheTtlSeconds <= 0) throw new TypeError("enterpriseManagedAuthorization.jwksCacheTtlSeconds must be greater than 0");
		if (options.clockSkewSeconds !== void 0 && options.clockSkewSeconds < 0) throw new TypeError("enterpriseManagedAuthorization.clockSkewSeconds must be non-negative");
		if (options.maxAssertionLifetimeSeconds !== void 0 && options.maxAssertionLifetimeSeconds <= 0) throw new TypeError("enterpriseManagedAuthorization.maxAssertionLifetimeSeconds must be greater than 0");
	}
	/**
	* Main fetch handler for the Worker
	* Routes requests to the appropriate handler based on the URL
	* @param request - The HTTP request
	* @param env - Cloudflare Worker environment variables
	* @param ctx - Cloudflare Worker execution context
	* @returns A Promise resolving to an HTTP Response
	*/
	async fetch(request, env, ctx) {
		return this.fetchForRoles(request, env, ctx, "combined");
	}
	async fetchAuthorizationServer(request, env, ctx) {
		return this.fetchForRoles(request, env, ctx, "authorization-server");
	}
	async fetchForRoles(request, env, ctx, role) {
		const url = new URL(request.url);
		const servesProtectedResources = role === "combined";
		const metadataResourceServer = servesProtectedResources ? this.findResourceServerForMetadataUrl(url) : void 0;
		const apiRoute = servesProtectedResources ? this.findApiRouteForUrl(url) : void 0;
		if (request.method === "OPTIONS") {
			if (apiRoute !== void 0 || this.isAuthorizationServerMetadataRequest(url) || servesProtectedResources && this.isProtectedResourceMetadataPath(url) || this.isTokenEndpoint(url) || this.options.clientRegistrationEndpoint && this.isClientRegistrationEndpoint(url)) return withCorsHeaders(new Response(null, {
				status: 204,
				headers: { "Content-Length": "0" }
			}), request);
		}
		if (this.isAuthorizationServerMetadataRequest(url)) {
			if (request.method !== "GET" && request.method !== "HEAD") return withCorsHeaders(new Response(null, {
				status: 405,
				headers: { Allow: "GET, HEAD, OPTIONS" }
			}), request);
			return withCorsHeaders(withoutBodyForHead(request, await this.handleMetadataDiscovery(url)), request);
		}
		if (servesProtectedResources && this.isProtectedResourceMetadataPath(url)) {
			if (!metadataResourceServer) return withCorsHeaders(new Response(null, { status: 404 }), request);
			if (request.method !== "GET" && request.method !== "HEAD") return withCorsHeaders(new Response(null, {
				status: 405,
				headers: { Allow: "GET, HEAD, OPTIONS" }
			}), request);
			return withCorsHeaders(withoutBodyForHead(request, this.handleProtectedResourceMetadata(url, metadataResourceServer)), request);
		}
		if (this.isTokenEndpoint(url)) {
			const parsed = await this.parseTokenEndpointRequest(request, env);
			if (parsed instanceof Response) return withCorsHeaders(parsed, request);
			let response;
			if (parsed.isRevocationRequest) response = await this.revokeToken(parsed.body, parsed.clientInfo, env);
			else response = await this.handleTokenRequest(parsed.body, parsed.clientInfo, parsed.clientAuthMethod, env, url, request);
			if (response.ok && !this.errorResponses.has(response)) await this.renewClientRegistrationIfDue(env, parsed.clientInfo, Math.floor(Date.now() / 1e3));
			return withCorsHeaders(response, request);
		}
		if (this.options.clientRegistrationEndpoint && this.isClientRegistrationEndpoint(url)) return withCorsHeaders(await this.handleClientRegistration(request, env), request);
		if (apiRoute) return withCorsHeaders(await this.handleApiRequest(request, env, ctx, apiRoute), request);
		const defaultHandler = this.typedDefaultHandler;
		if (!defaultHandler) return new Response(null, { status: 404 });
		if (!env.OAUTH_PROVIDER) env.OAUTH_PROVIDER = this.createOAuthHelpers(env);
		if (defaultHandler.type === HandlerType.EXPORTED_HANDLER) return defaultHandler.handler.fetch(request, env, ctx);
		return new defaultHandler.handler(ctx, env).fetch(request);
	}
	/**
	* Decodes a token and returns token data with decrypted props
	* @param token - The granted token
	* @param env - Cloudflare Worker environment variables
	* @returns Promise resolving to token data with decrypted props, or null if token is invalid
	*/
	async unwrapToken(token, env) {
		const parts = token.split(":");
		if (!(parts.length === 3)) return null;
		const [userId, grantId] = parts;
		const id = await generateTokenId(token);
		const tokenData = await env.OAUTH_KV.get(`token:${userId}:${grantId}:${id}`, { type: "json" });
		if (!tokenData) return null;
		const now = Math.floor(Date.now() / 1e3);
		if (tokenData.expiresAt < now) return null;
		const decryptedProps = await decryptProps(await unwrapKeyWithToken(token, tokenData.wrappedEncryptionKey), tokenData.grant.encryptedProps);
		const { grant } = tokenData;
		return {
			id: tokenData.id,
			grantId: tokenData.grantId,
			userId: tokenData.userId,
			createdAt: tokenData.createdAt,
			expiresAt: tokenData.expiresAt,
			audience: tokenData.audience,
			scope: tokenData.scope || grant.scope,
			grant: {
				clientId: grant.clientId,
				scope: grant.scope,
				props: decryptedProps
			}
		};
	}
	async validateAccessToken(token, resource, env) {
		const configuredResource = this.findConfiguredResource(resource);
		if (!configuredResource) throw new TypeError("resource must name one registered protected resource");
		const summary = await this.unwrapToken(token, env);
		if (!summary || !isExactResource(this.resolveStoredTokenAudience(summary.audience), configuredResource)) return null;
		return {
			props: summary.grant.props,
			audience: configuredResource,
			expiresAt: summary.expiresAt,
			scope: summary.scope,
			userId: summary.userId,
			clientId: summary.grant.clientId
		};
	}
	/**
	* Determines if an endpoint configuration is a path or a full URL
	* @param endpoint - The endpoint configuration
	* @returns True if the endpoint is a path (starts with /), false if it's a full URL
	*/
	isPath(endpoint) {
		return endpoint.startsWith("/");
	}
	/**
	* Matches a URL against an endpoint pattern that can be a full URL or just a path
	* @param url - The URL to check
	* @param endpoint - The endpoint pattern (full URL or path)
	* @returns True if the URL matches the endpoint pattern
	*/
	matchEndpoint(url, endpoint, allowAdditionalQuery = false) {
		if (!this.explicitIssuer) {
			if (this.isPath(endpoint)) return url.pathname === endpoint;
			const legacyEndpoint = new URL(endpoint);
			return url.hostname === legacyEndpoint.hostname && url.pathname === legacyEndpoint.pathname;
		}
		const endpointUrl = new URL(this.getFullEndpointUrl(endpoint, url));
		if (url.origin !== endpointUrl.origin || url.pathname !== endpointUrl.pathname) return false;
		const unmatchedActualQuery = [...url.searchParams.entries()];
		const configuredQueryNames = /* @__PURE__ */ new Set();
		for (const [name, value] of endpointUrl.searchParams) {
			configuredQueryNames.add(name);
			const match = unmatchedActualQuery.findIndex(([actualName, actualValue]) => {
				return actualName === name && actualValue === value;
			});
			if (match === -1) return false;
			unmatchedActualQuery.splice(match, 1);
		}
		if (!allowAdditionalQuery) return unmatchedActualQuery.length === 0;
		return unmatchedActualQuery.every(([name]) => !configuredQueryNames.has(name));
	}
	/**
	* Checks if a URL matches the configured token endpoint
	* @param url - The URL to check
	* @returns True if the URL matches the token endpoint
	*/
	isTokenEndpoint(url) {
		return this.matchEndpoint(url, this.options.tokenEndpoint, true);
	}
	isAuthorizationEndpointRequest(url) {
		return this.matchEndpoint(url, this.options.authorizeEndpoint, true);
	}
	/**
	* Checks if a URL matches the configured client registration endpoint
	* @param url - The URL to check
	* @returns True if the URL matches the client registration endpoint
	*/
	isClientRegistrationEndpoint(url) {
		if (!this.options.clientRegistrationEndpoint) return false;
		return this.matchEndpoint(url, this.options.clientRegistrationEndpoint, true);
	}
	/**
	* Checks if a URL is a request for OAuth Protected Resource Metadata (RFC 9728).
	* Only the well-known URL constructed from the configured canonical resource
	* may return its document; aliases would violate RFC 9728 §3.3.
	*/
	findResourceServerForMetadataUrl(url) {
		return this.resourceServers.find((server) => {
			const expected = new URL(this.getConfiguredResourceMetadataUrl(server.resourceMetadata.resource));
			return url.origin === expected.origin && url.pathname === expected.pathname && requestCarriesResourceQuery(url, expected);
		});
	}
	/** Exact RFC 8414 discovery location for the configured issuer. */
	getAuthorizationServerMetadataUrl(requestUrl) {
		if (!this.explicitIssuer) return `${requestUrl.origin}/.well-known/oauth-authorization-server`;
		const issuer = new URL(this.explicitIssuer);
		const issuerPath = issuer.pathname === "/" ? "" : issuer.pathname.replace(/\/+$/, "");
		return `${issuer.origin}/.well-known/oauth-authorization-server${issuerPath}`;
	}
	isAuthorizationServerMetadataRequest(url) {
		const expected = new URL(this.getAuthorizationServerMetadataUrl(url));
		return url.origin === expected.origin && url.pathname === expected.pathname;
	}
	/** Whether this instance is the role-based authorization server with a fixed issuer. */
	get hasExplicitIssuer() {
		return this.explicitIssuer !== void 0;
	}
	/** Whether a URL is in the RFC 9728 protected-resource metadata namespace. */
	isProtectedResourceMetadataPath(url) {
		return url.pathname === PROTECTED_RESOURCE_WELL_KNOWN_PREFIX || url.pathname.startsWith(PROTECTED_RESOURCE_WELL_KNOWN_PREFIX + "/");
	}
	createInvalidClientResponse(description, basicAuthenticationAttempted, internal, request) {
		return this.createErrorResponse("invalid_client", {
			description,
			statusCode: 401,
			...basicAuthenticationAttempted ? { headers: { "WWW-Authenticate": BASIC_AUTH_CHALLENGE } } : {}
		}, internal, request);
	}
	/**
	* Parses and validates a token endpoint request (used for both token exchange and revocation)
	* @param request - The HTTP request to parse
	* @returns Promise with parsed body and client info, or error response
	*/
	async parseTokenEndpointRequest(request, env) {
		if (request.method !== "POST") return this.createErrorResponse("invalid_request", {
			description: "Method not allowed",
			statusCode: 405,
			headers: { Allow: "POST, OPTIONS" }
		}, {
			category: "token-endpoint-request",
			reason: "method_not_allowed"
		});
		const contentType = request.headers.get("Content-Type") || "";
		let body = {};
		if (contentType.split(";")[0].trim().toLowerCase() !== "application/x-www-form-urlencoded") return this.createErrorResponse("invalid_request", {
			description: "Content-Type must be application/x-www-form-urlencoded",
			statusCode: 400
		}, {
			category: "token-endpoint-request",
			reason: "unsupported_content_type"
		});
		let formData;
		try {
			formData = await request.formData();
		} catch {
			return this.createErrorResponse("invalid_request", {
				description: "Request body must be valid application/x-www-form-urlencoded data",
				statusCode: 400
			}, {
				category: "token-endpoint-request",
				reason: "malformed_request_body"
			});
		}
		const processedKeys = /* @__PURE__ */ new Set();
		for (const key of formData.keys()) {
			if (processedKeys.has(key)) continue;
			processedKeys.add(key);
			const allValues = CLIENT_AUTHENTICATION_PARAMETERS.has(key) ? formData.getAll(key).filter((entry) => entry !== "") : formData.getAll(key);
			if (allValues.length === 0) continue;
			if (key !== "resource" && allValues.length > 1) return this.createErrorResponse("invalid_request", {
				description: `Request parameter "${key}" must not be repeated`,
				statusCode: 400
			}, {
				category: "token-endpoint-request",
				reason: "repeated_parameter",
				detail: { parameter: key }
			});
			body[key] = allValues.length > 1 ? allValues : allValues[0];
		}
		const basicAuthorization = parseBasicAuthorizationHeader(request.headers.get("Authorization"));
		const basicAuthenticationAttempted = basicAuthorization.kind !== "not-basic";
		const sent = (name) => body[name] !== void 0;
		const clientAssertionAttempted = sent("client_assertion") || sent("client_assertion_type");
		let clientId = "";
		let clientSecret = "";
		if (basicAuthenticationAttempted) {
			if (sent("client_id") || sent("client_secret") || clientAssertionAttempted) return this.createErrorResponse("invalid_request", {
				description: "Client must not use multiple authentication methods",
				statusCode: 400
			}, {
				category: "client-authentication",
				reason: "multiple_authentication_methods"
			});
			if (basicAuthorization.kind === "malformed") return this.createInvalidClientResponse("Client authentication failed: invalid Basic credentials", basicAuthenticationAttempted, {
				category: "client-authentication",
				reason: "malformed_basic_credentials"
			});
			clientId = basicAuthorization.clientId;
			clientSecret = basicAuthorization.clientSecret;
		} else if (clientAssertionAttempted) {
			if (sent("client_secret")) return this.createErrorResponse("invalid_request", {
				description: "Client must not use multiple authentication methods",
				statusCode: 400
			}, {
				category: "client-authentication",
				reason: "multiple_authentication_methods"
			});
			if (!sent("client_assertion") || !sent("client_assertion_type")) return this.createErrorResponse("invalid_request", {
				description: "client_assertion and client_assertion_type must be sent together",
				statusCode: 400
			}, {
				category: "client-authentication",
				reason: "client_assertion_incomplete"
			});
			clientId = body.client_id || readClientAssertionIssuer(body.client_assertion) || "";
		} else {
			clientId = body.client_id;
			clientSecret = body.client_secret || "";
		}
		if (!clientId) return this.createInvalidClientResponse("Client ID is required", basicAuthenticationAttempted, {
			category: "client-authentication",
			reason: "client_id_missing"
		});
		let clientInfo;
		try {
			clientInfo = await this.getClient(env, clientId);
		} catch (error) {
			if (error instanceof CimdFetchError) return this.createInvalidClientResponse("Client not found", basicAuthenticationAttempted, {
				category: "client-id-metadata-document",
				reason: error.reason,
				detail: {
					metadataUrl: error.metadataUrl,
					message: error.detail
				}
			}, request);
			throw error;
		}
		if (!clientInfo) return this.createInvalidClientResponse("Client not found", basicAuthenticationAttempted, {
			category: "client-authentication",
			reason: "client_not_found"
		});
		const presentedAuthMethod = basicAuthenticationAttempted ? "client_secret_basic" : clientAssertionAttempted ? "private_key_jwt" : sent("client_secret") ? "client_secret_post" : "none";
		const registeredAuthMethod = clientInfo.tokenEndpointAuthMethod;
		if (!isClientAuthMethodAllowed(clientInfo, presentedAuthMethod, !!this.options.clientIdMetadataDocumentEnabled && isClientIdMetadataDocumentUrl(clientInfo.clientId))) return this.createInvalidClientResponse("Client authentication failed", basicAuthenticationAttempted, {
			category: "client-authentication",
			reason: "token_endpoint_auth_method_mismatch",
			detail: {
				clientId: clientInfo.clientId,
				registeredMethod: registeredAuthMethod,
				presentedMethod: presentedAuthMethod
			}
		});
		if (presentedAuthMethod === "private_key_jwt") {
			const failure = await this.verifyClientAssertion(body, clientInfo, env, request);
			if (failure) return failure;
		} else if (presentedAuthMethod !== "none") {
			if (!clientSecret) return this.createInvalidClientResponse("Client authentication failed: missing client_secret", basicAuthenticationAttempted, {
				category: "client-authentication",
				reason: "client_secret_missing"
			});
			if (!clientInfo.clientSecret) return this.createInvalidClientResponse("Client authentication failed: client has no registered secret", basicAuthenticationAttempted, {
				category: "client-authentication",
				reason: "client_secret_not_registered"
			});
			if (await hashSecret(clientSecret) !== clientInfo.clientSecret) return this.createInvalidClientResponse("Client authentication failed: invalid client_secret", basicAuthenticationAttempted, {
				category: "client-authentication",
				reason: "client_secret_mismatch"
			});
		}
		const isRevocationRequest = !body.grant_type && !!body.token;
		return {
			body,
			clientInfo,
			clientAuthMethod: presentedAuthMethod,
			isRevocationRequest
		};
	}
	/**
	* Authenticates a `private_key_jwt` request (RFC 7523 §2.2). The method check has already
	* confirmed that the client registered the method, which only a CIMD client with usable keys can.
	* @returns An `invalid_client` response, or `undefined` once the assertion verified and was consumed
	*/
	async verifyClientAssertion(body, clientInfo, env, request) {
		const keys = clientInfo.clientAssertionKeys;
		const verifier = this.clientAssertionVerifier;
		if (!keys || !verifier) throw new Error("private_key_jwt client resolved without keys or a verifier");
		if (body.client_assertion_type !== JWT_BEARER_CLIENT_ASSERTION_TYPE) return this.createInvalidClientResponse("Client authentication failed", false, {
			category: "client-authentication",
			reason: "client_assertion_type_unsupported",
			detail: {
				clientId: clientInfo.clientId,
				clientAssertionType: String(body.client_assertion_type)
			}
		});
		const requestUrl = new URL(request.url);
		const verified = await verifier.verify({
			assertion: body.client_assertion,
			clientId: clientInfo.clientId,
			keys,
			issuer: this.getAuthorizationServerIssuer(requestUrl),
			tokenEndpoint: this.getFullEndpointUrl(this.options.tokenEndpoint, requestUrl),
			env
		});
		if (verified.ok) return void 0;
		return this.createInvalidClientResponse("Client authentication failed", false, {
			category: "client-authentication",
			reason: "client_assertion_invalid",
			detail: {
				clientId: clientInfo.clientId,
				...verified.error
			}
		}, request);
	}
	/**
	* Checks if a URL matches a specific API route
	* @param url - The URL to check
	* @param route - The API route to check against
	* @returns True if the URL matches the API route
	*/
	matchApiRoute(url, route) {
		const pathMatches = (configuredPath, rootMatchesDescendants) => {
			if (configuredPath === "/") return rootMatchesDescendants || url.pathname === "/";
			const normalized = configuredPath.endsWith("/") ? configuredPath.slice(0, -1) : configuredPath;
			return url.pathname === normalized || url.pathname.startsWith(normalized + "/");
		};
		if (this.isPath(route)) return pathMatches(route, false);
		else {
			const apiUrl = new URL(route);
			return url.origin === apiUrl.origin && pathMatches(apiUrl.pathname, true) && requestCarriesResourceQuery(url, apiUrl);
		}
	}
	/**
	* Finds the appropriate API handler for a URL
	* @param url - The URL to find a handler for
	* @returns The TypedHandler for the URL, or undefined if no handler matches
	*/
	findApiRouteForUrl(url) {
		return this.typedApiHandlers.filter(({ route }) => this.matchApiRoute(url, route)).sort((left, right) => new URL(right.route, url.origin).pathname.length - new URL(left.route, url.origin).pathname.length)[0];
	}
	/**
	* Gets the full URL for an endpoint, using the provided request URL's
	* origin for endpoints specified as just paths
	* @param endpoint - The endpoint configuration (path or full URL)
	* @param requestUrl - The URL of the incoming request
	* @returns The full URL for the endpoint
	*/
	getFullEndpointUrl(endpoint, requestUrl) {
		if (this.isPath(endpoint)) return `${this.explicitIssuer ? new URL(this.explicitIssuer).origin : requestUrl.origin}${endpoint}`;
		else return endpoint;
	}
	/**
	* Gets the authorization server issuer using the same derivation as RFC 8414 metadata.
	*/
	getAuthorizationServerIssuer(requestUrl) {
		if (this.explicitIssuer) return this.explicitIssuer;
		const tokenEndpoint = this.getFullEndpointUrl(this.options.tokenEndpoint, requestUrl);
		return new URL(tokenEndpoint).origin;
	}
	/**
	* Handles the OAuth metadata discovery endpoint
	* Implements RFC 8414 for OAuth Server Metadata
	* @param requestUrl - The URL of the incoming request
	* @returns Response with OAuth server metadata
	*/
	async handleMetadataDiscovery(requestUrl) {
		const tokenEndpoint = this.getFullEndpointUrl(this.options.tokenEndpoint, requestUrl);
		const authorizeEndpoint = this.getFullEndpointUrl(this.options.authorizeEndpoint, requestUrl);
		let registrationEndpoint = void 0;
		if (this.options.clientRegistrationEndpoint) registrationEndpoint = this.getFullEndpointUrl(this.options.clientRegistrationEndpoint, requestUrl);
		const responseTypesSupported = this.serverCapabilities.responseTypes;
		const grantTypesSupported = this.serverCapabilities.grantTypes;
		const authorizationGrantProfilesSupported = this.options.enterpriseManagedAuthorization ? [EMA_ID_JAG_GRANT_PROFILE] : [];
		const cimdSupported = !!this.options.clientIdMetadataDocumentEnabled && this.hasGlobalFetchStrictlyPublic();
		const metadata = {
			issuer: this.getAuthorizationServerIssuer(requestUrl),
			authorization_endpoint: authorizeEndpoint,
			token_endpoint: tokenEndpoint,
			...this.resourceServers.length > 0 ? { protected_resources: this.resourceServers.map((server) => server.resourceMetadata.resource) } : {},
			registration_endpoint: registrationEndpoint,
			scopes_supported: this.options.scopesSupported,
			response_types_supported: responseTypesSupported,
			response_modes_supported: ["query"],
			grant_types_supported: grantTypesSupported,
			...authorizationGrantProfilesSupported.length > 0 ? { authorization_grant_profiles_supported: authorizationGrantProfilesSupported } : {},
			token_endpoint_auth_methods_supported: [...this.serverCapabilities.tokenEndpointAuthMethods, ...cimdSupported ? ["private_key_jwt"] : []],
			...cimdSupported ? { token_endpoint_auth_signing_alg_values_supported: [...CLIENT_ASSERTION_ALGORITHMS] } : {},
			revocation_endpoint: tokenEndpoint,
			code_challenge_methods_supported: this.serverCapabilities.codeChallengeMethods,
			authorization_response_iss_parameter_supported: true,
			client_id_metadata_document_supported: cimdSupported
		};
		return new Response(JSON.stringify(metadata), { headers: { "Content-Type": "application/json" } });
	}
	/** Scopes that are baseline requirements of the protected resource itself. */
	getProtectedResourceScopes(resourceServer) {
		return this.normalizeProtectedResourceScopes(resourceServer.resourceMetadata.scopes_supported ?? []);
	}
	/** Deduplicate resource-facing scopes and remove authorization-server-only capabilities. */
	normalizeProtectedResourceScopes(scopes) {
		return baselineResourceScopes(scopes);
	}
	/**
	* Handles the OAuth Protected Resource Metadata endpoint
	* Implements RFC 9728 for OAuth Protected Resource Metadata
	* @param requestUrl - The URL of the incoming request
	* @returns Response with protected resource metadata
	*/
	handleProtectedResourceMetadata(requestUrl, resourceServer) {
		const rm = resourceServer.resourceMetadata;
		const authorizationServer = this.getAuthorizationServerIssuer(requestUrl);
		const resourceScopes = this.getProtectedResourceScopes(resourceServer);
		const metadata = {
			resource: rm.resource,
			authorization_servers: rm.authorization_servers ?? [authorizationServer],
			...resourceScopes.length > 0 ? { scopes_supported: resourceScopes } : {},
			bearer_methods_supported: rm.bearer_methods_supported ?? ["header"]
		};
		if (rm.resource_name) metadata.resource_name = rm.resource_name;
		return new Response(JSON.stringify(metadata), { headers: { "Content-Type": "application/json" } });
	}
	/**
	* Handles client authentication and token issuance via the token endpoint
	* Supports authorization_code and refresh_token grant types
	* @param body - The parsed request body
	* @param clientInfo - The authenticated client information
	* @param env - Cloudflare Worker environment variables
	* @returns Response with token data or error
	*/
	async handleTokenRequest(body, clientInfo, clientAuthMethod, env, requestUrl, request) {
		try {
			const grantType = body.grant_type;
			if (!(grantType === GrantType.AUTHORIZATION_CODE || grantType === GrantType.REFRESH_TOKEN || grantType === GrantType.TOKEN_EXCHANGE && !!this.options.allowTokenExchangeGrant || grantType === GrantType.JWT_BEARER && !!this.options.enterpriseManagedAuthorization)) return this.createErrorResponse("unsupported_grant_type", { description: "Grant type not supported" }, {
				category: "token-endpoint-request",
				reason: "grant_type_not_supported"
			});
			if (grantType !== GrantType.JWT_BEARER && Array.isArray(clientInfo.grantTypes)) {
				const registered = clientInfo.grantTypes;
				if (!(registered.includes(grantType) || grantType === GrantType.REFRESH_TOKEN && registered.includes(GrantType.AUTHORIZATION_CODE))) return this.createErrorResponse("unauthorized_client", { description: "The client is not registered for this grant type" }, {
					category: "token-endpoint-request",
					reason: "grant_type_not_registered"
				});
			}
			if (grantType !== GrantType.REFRESH_TOKEN) this.validateTokenRequestResourceIndicator(body.resource);
			if (grantType === GrantType.AUTHORIZATION_CODE) return await this.handleAuthorizationCodeGrant(body, clientInfo, env);
			else if (grantType === GrantType.REFRESH_TOKEN) return await this.handleRefreshTokenGrant(body, clientInfo, env);
			else if (grantType === GrantType.TOKEN_EXCHANGE && this.options.allowTokenExchangeGrant) return await this.handleTokenExchangeGrant(body, clientInfo, env);
			else if (grantType === GrantType.JWT_BEARER) return await this.handleJwtBearerGrant(body, clientInfo, clientAuthMethod, env, requestUrl, request);
			throw new Error("Unreachable supported grant type");
		} catch (error) {
			const response = this.createOAuthErrorResponse(error);
			if (response) return response;
			throw error;
		}
	}
	/**
	* Build a structured OAuth token-endpoint response from an OAuth error.
	*
	* The supported form is throwing this package's exported `OAuthError` from
	* token issuance or `tokenExchangeCallback`. Anything else is re-thrown so
	* unexpected failures still surface as 500s.
	*/
	/**
	* Run `tokenExchangeCallback`. An `invalid_grant` it throws means the grant can never work again
	* (RFC 6749 §5.2: invalid, expired, or revoked; transient failures are `temporarily_unavailable`),
	* so the grant it ran for is revoked, with its tokens, before the error answers. A failed
	* revocation is logged and the callback's error still answers the request.
	*/
	async callTokenExchangeCallback(options, env) {
		try {
			return await Promise.resolve(this.options.tokenExchangeCallback({
				...options,
				env
			}));
		} catch (error) {
			if (error instanceof OAuthError && error.code === "invalid_grant") try {
				await this.createOAuthHelpers(env).revokeGrant(options.grantId, options.userId);
			} catch (revokeError) {
				console.warn(`Failed to revoke grant ${options.grantId} after tokenExchangeCallback answered invalid_grant:`, revokeError);
			}
			throw error;
		}
	}
	createOAuthErrorResponse(error) {
		if (!(error instanceof OAuthError)) return void 0;
		return this.createErrorResponse(error.code, error.options, error.options.internal ?? {
			category: "token-exchange-callback",
			reason: "callback_error",
			detail: error
		});
	}
	/**
	* Build a structured protected-resource response from an external-token error.
	*
	* Only this package's exported `ExternalTokenError` is converted. Standard
	* bearer failures receive an RFC 6750 / RFC 9728 challenge unless the caller
	* supplied one. Other errors retain the pre-existing behavior and are re-thrown.
	*/
	createExternalTokenErrorResponse(error, resourceMetadataUrl, resourceServer) {
		if (!(error instanceof ExternalTokenError)) return void 0;
		const headers = error.headers ?? {};
		const hasChallenge = Object.keys(headers).some((name) => name.toLowerCase() === "www-authenticate");
		const isBearerError = error.code === "invalid_token" && error.statusCode === 401 || error.code === "insufficient_scope" && error.statusCode === 403;
		let challengeHeaders;
		if (isBearerError && !hasChallenge) {
			const requiredScopes = [...new Set(error.requiredScopes ?? [])];
			if (requiredScopes.some((scope) => !isValidOAuthScopeToken(scope))) throw new TypeError("ExternalTokenError requiredScopes must contain valid OAuth scope tokens");
			challengeHeaders = {
				...headers,
				"WWW-Authenticate": this.buildWwwAuthenticateHeader(resourceMetadataUrl, error.code, void 0, requiredScopes, resourceServer)
			};
		}
		return this.createErrorResponse(error.code, {
			description: error.description,
			statusCode: error.statusCode,
			headers: challengeHeaders ?? headers
		}, {
			category: "protected-resource",
			reason: "resolver_rejected",
			detail: error
		});
	}
	/**
	* Handles the authorization code grant type
	* Exchanges an authorization code for access and refresh tokens
	* @param body - The parsed request body
	* @param clientInfo - The authenticated client information
	* @param env - Cloudflare Worker environment variables
	* @returns Response with token data or error
	*/
	async handleAuthorizationCodeGrant(body, clientInfo, env) {
		const code = body.code;
		const redirectUri = body.redirect_uri;
		const codeVerifier = body.code_verifier;
		if (!code) return this.createErrorResponse("invalid_request", { description: "Authorization code is required" }, {
			category: "authorization-code-grant",
			reason: "code_missing"
		});
		const codeParts = code.split(":");
		if (codeParts.length !== 3) return this.createErrorResponse("invalid_grant", { description: "Invalid authorization code format" }, {
			category: "authorization-code-grant",
			reason: "code_malformed"
		});
		const [userId, grantId, _] = codeParts;
		const grantKey = `grant:${userId}:${grantId}`;
		const grantData = await env.OAUTH_KV.get(grantKey, { type: "json" });
		if (!grantData) return this.createErrorResponse("invalid_grant", { description: "Grant not found or authorization code expired" }, {
			category: "authorization-code-grant",
			reason: "grant_not_found"
		});
		const codeHash = await hashSecret(code);
		if (!grantData.authCodeId || codeHash !== grantData.authCodeId) return this.createErrorResponse("invalid_grant", { description: "Invalid authorization code" }, {
			category: "authorization-code-grant",
			reason: "code_mismatch"
		});
		if (grantData.clientId !== clientInfo.clientId) return this.createErrorResponse("invalid_grant", { description: "Client ID mismatch" }, {
			category: "authorization-code-grant",
			reason: "client_mismatch"
		});
		if (!grantData.authCodeWrappedKey) {
			try {
				await this.createOAuthHelpers(env).revokeGrant(grantId, userId);
			} catch {}
			return this.createErrorResponse("invalid_grant", { description: "Authorization code already used" }, {
				category: "authorization-code-grant",
				reason: "code_replayed"
			});
		}
		try {
			if (grantData.codeChallenge) validatePkceCodeChallengeMethod(this.serverCapabilities, grantData.codeChallengeMethod);
			else normalizePkceCodeChallengeMethod(grantData.codeChallengeMethod);
		} catch (error) {
			return this.createErrorResponse("invalid_grant", { description: error instanceof Error ? error.message : "Invalid PKCE code_challenge_method" }, {
				category: "authorization-code-grant",
				reason: "pkce_method_invalid",
				detail: error
			});
		}
		const isPkceEnabled = !!grantData.codeChallenge;
		if (!redirectUri && !isPkceEnabled) return this.createErrorResponse("invalid_request", { description: "redirect_uri is required when not using PKCE" }, {
			category: "authorization-code-grant",
			reason: "redirect_uri_missing"
		});
		if (redirectUri && !isValidRedirectUri(redirectUri, clientInfo.redirectUris)) return this.createErrorResponse("invalid_grant", { description: "Invalid redirect URI" }, {
			category: "authorization-code-grant",
			reason: "redirect_uri_invalid"
		});
		if (redirectUri && grantData.redirectUri !== void 0 && redirectUri !== grantData.redirectUri) return this.createErrorResponse("invalid_grant", { description: "redirect_uri does not match the authorization request" }, {
			category: "authorization-code-grant",
			reason: "redirect_uri_mismatch"
		});
		if (!isPkceEnabled && codeVerifier) return this.createErrorResponse("invalid_request", { description: "code_verifier provided for a flow that did not use PKCE" }, {
			category: "authorization-code-grant",
			reason: "unexpected_code_verifier"
		});
		if (isPkceEnabled) {
			if (!codeVerifier) return this.createErrorResponse("invalid_request", { description: "code_verifier is required for PKCE" }, {
				category: "authorization-code-grant",
				reason: "code_verifier_missing"
			});
			const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
			if (base64UrlEncode(String.fromCharCode(...new Uint8Array(hashBuffer))) !== grantData.codeChallenge) return this.createErrorResponse("invalid_grant", { description: "Invalid PKCE code_verifier" }, {
				category: "authorization-code-grant",
				reason: "code_verifier_mismatch"
			});
		}
		const resourceResolution = this.resolveTokenResource(body.resource, grantData);
		const audience = resourceResolution.audience;
		let accessTokenTTL = this.options.accessTokenTTL;
		let refreshTokenTTL = this.options.refreshTokenTTL;
		const encryptionKey = await unwrapKeyWithToken(code, grantData.authCodeWrappedKey);
		let grantEncryptionKey = encryptionKey;
		let accessTokenEncryptionKey = encryptionKey;
		let encryptedAccessTokenProps = grantData.encryptedProps;
		let tokenScopes = this.downscope(body.scope, grantData.scope);
		if (grantsNoneOfTheRequestedScopes(body.scope, tokenScopes)) return this.createErrorResponse("invalid_scope", { description: "None of the requested scopes were granted" }, {
			category: "authorization-code-grant",
			reason: "scope_not_granted"
		});
		if (this.options.tokenExchangeCallback) {
			const decryptedProps = await decryptProps(encryptionKey, grantData.encryptedProps);
			let grantProps = decryptedProps;
			let accessTokenProps = decryptedProps;
			const callbackOptions = {
				grantType: GrantType.AUTHORIZATION_CODE,
				clientId: clientInfo.clientId,
				subjectClientId: grantData.clientId,
				userId,
				grantId,
				scope: grantData.scope,
				requestedScope: tokenScopes,
				resource: audience,
				props: decryptedProps
			};
			const callbackResult = await this.callTokenExchangeCallback(callbackOptions, env);
			if (callbackResult) {
				if (callbackResult.newProps) {
					grantProps = callbackResult.newProps;
					if (!callbackResult.accessTokenProps) accessTokenProps = callbackResult.newProps;
				}
				if (callbackResult.accessTokenProps) accessTokenProps = callbackResult.accessTokenProps;
				if (callbackResult.accessTokenTTL !== void 0) accessTokenTTL = callbackResult.accessTokenTTL;
				if (callbackResult.refreshTokenTTL !== void 0) {
					if (!isValidRefreshTokenTTL(callbackResult.refreshTokenTTL)) return this.createErrorResponse("invalid_request", { description: `refreshTokenTTL must be 0 (no refresh token) or an integer of at least ${KV_MIN_EXPIRATION_TTL_SECONDS} seconds` }, {
						category: "authorization-code-grant",
						reason: "refresh_token_ttl_invalid"
					});
					refreshTokenTTL = callbackResult.refreshTokenTTL;
				}
				if (callbackResult.accessTokenScope) tokenScopes = this.downscope(callbackResult.accessTokenScope, grantData.scope);
			}
			const grantResult = await encryptProps(grantProps);
			grantData.encryptedProps = grantResult.encryptedData;
			grantEncryptionKey = grantResult.key;
			if (accessTokenProps !== grantProps) {
				const tokenResult = await encryptProps(accessTokenProps);
				encryptedAccessTokenProps = tokenResult.encryptedData;
				accessTokenEncryptionKey = tokenResult.key;
			} else {
				encryptedAccessTokenProps = grantData.encryptedProps;
				accessTokenEncryptionKey = grantEncryptionKey;
			}
		}
		if (!isValidAccessTokenTTL(accessTokenTTL)) return this.createErrorResponse("invalid_request", { description: "Requested token lifetime must be at least 60 seconds" }, {
			category: "authorization-code-grant",
			reason: "requested_ttl_too_short"
		});
		const now = Math.floor(Date.now() / 1e3);
		const useRefreshToken = refreshTokenTTL !== 0;
		delete grantData.codeChallenge;
		delete grantData.codeChallengeMethod;
		delete grantData.authCodeWrappedKey;
		let refreshToken;
		if (useRefreshToken) {
			refreshToken = `${userId}:${grantId}:${generateRandomString(TOKEN_LENGTH)}`;
			const refreshTokenId = await generateTokenId(refreshToken);
			const refreshTokenWrappedKey = await wrapKeyWithToken(refreshToken, grantEncryptionKey);
			const expiresAt = refreshTokenTTL !== void 0 ? now + refreshTokenTTL : void 0;
			grantData.refreshTokenId = refreshTokenId;
			grantData.refreshTokenWrappedKey = refreshTokenWrappedKey;
			grantData.previousRefreshTokenId = void 0;
			grantData.previousRefreshTokenWrappedKey = void 0;
			grantData.expiresAt = expiresAt;
		} else grantData.expiresAt = now + accessTokenTTL;
		if (resourceResolution.grantResourceBackfill) grantData.resource = resourceResolution.grantResourceBackfill;
		await this.saveGrantWithTTL(env, grantKey, grantData, now);
		const tokenResponse = {
			access_token: await this.createAccessToken({
				userId,
				grantId,
				clientId: grantData.clientId,
				scope: tokenScopes,
				encryptedProps: encryptedAccessTokenProps,
				encryptionKey: accessTokenEncryptionKey,
				expiresIn: accessTokenTTL,
				audience,
				env
			}),
			token_type: "bearer",
			expires_in: accessTokenTTL,
			scope: tokenScopes.join(" "),
			resource: audience
		};
		if (refreshToken) tokenResponse.refresh_token = refreshToken;
		return new Response(JSON.stringify(tokenResponse), { headers: {
			"Content-Type": "application/json",
			...NO_CACHE_HEADERS
		} });
	}
	/**
	* Handles the refresh token grant type
	* Issues a new access token using a refresh token
	* @param body - The parsed request body
	* @param clientInfo - The authenticated client information
	* @param env - Cloudflare Worker environment variables
	* @returns Response with token data or error
	*/
	async handleRefreshTokenGrant(body, clientInfo, env) {
		const refreshToken = body.refresh_token;
		if (!refreshToken) return this.createErrorResponse("invalid_request", { description: "Refresh token is required" }, {
			category: "refresh-token-grant",
			reason: "refresh_token_missing"
		});
		const tokenParts = refreshToken.split(":");
		if (tokenParts.length !== 3) return this.createErrorResponse("invalid_grant", { description: "Invalid token format" }, {
			category: "refresh-token-grant",
			reason: "refresh_token_malformed"
		});
		const [userId, grantId, _] = tokenParts;
		const providedTokenHash = await generateTokenId(refreshToken);
		const grantKey = `grant:${userId}:${grantId}`;
		const grantData = await env.OAUTH_KV.get(grantKey, { type: "json" });
		if (!grantData) return this.createErrorResponse("invalid_grant", { description: "Grant not found" }, {
			category: "refresh-token-grant",
			reason: "grant_not_found"
		});
		const isCurrentToken = grantData.refreshTokenId === providedTokenHash;
		const isPreviousToken = grantData.previousRefreshTokenId === providedTokenHash;
		if (!isCurrentToken && !isPreviousToken) return this.createErrorResponse("invalid_grant", { description: "Invalid refresh token" }, {
			category: "refresh-token-grant",
			reason: "refresh_token_mismatch"
		});
		if (grantData.clientId !== clientInfo.clientId) return this.createErrorResponse("invalid_grant", { description: "Client ID mismatch" }, {
			category: "refresh-token-grant",
			reason: "client_mismatch"
		});
		if (grantData.expiresAt !== void 0) {
			const now$1 = Math.floor(Date.now() / 1e3);
			if (grantData.expiresAt - now$1 < KV_MIN_EXPIRATION_TTL_SECONDS) return this.createErrorResponse("invalid_grant", { description: "Refresh token has expired" }, {
				category: "refresh-token-grant",
				reason: "refresh_token_expired"
			});
		}
		const resourceResolution = this.resolveTokenResource(body.resource, grantData);
		const audience = resourceResolution.audience;
		const newAccessToken = `${userId}:${grantId}:${generateRandomString(TOKEN_LENGTH)}`;
		const accessTokenId = await generateTokenId(newAccessToken);
		let accessTokenTTL = this.options.accessTokenTTL;
		let refreshTokenIdleTTL = this.options.refreshTokenIdleTTL;
		let wrappedKeyToUse;
		if (isCurrentToken) wrappedKeyToUse = grantData.refreshTokenWrappedKey;
		else wrappedKeyToUse = grantData.previousRefreshTokenWrappedKey;
		const encryptionKey = await unwrapKeyWithToken(refreshToken, wrappedKeyToUse);
		let grantEncryptionKey = encryptionKey;
		let accessTokenEncryptionKey = encryptionKey;
		let encryptedAccessTokenProps = grantData.encryptedProps;
		let tokenScopes = this.downscope(body.scope, grantData.scope);
		if (grantsNoneOfTheRequestedScopes(body.scope, tokenScopes)) return this.createErrorResponse("invalid_scope", { description: "None of the requested scopes were granted" }, {
			category: "refresh-token-grant",
			reason: "scope_not_granted"
		});
		let grantPropsChanged = false;
		if (this.options.tokenExchangeCallback) {
			const decryptedProps = await decryptProps(encryptionKey, grantData.encryptedProps);
			let grantProps = decryptedProps;
			let accessTokenProps = decryptedProps;
			const callbackOptions = {
				grantType: GrantType.REFRESH_TOKEN,
				clientId: clientInfo.clientId,
				subjectClientId: grantData.clientId,
				userId,
				grantId,
				scope: grantData.scope,
				requestedScope: tokenScopes,
				resource: audience,
				props: decryptedProps
			};
			const callbackResult = await this.callTokenExchangeCallback(callbackOptions, env);
			if (callbackResult) {
				if (callbackResult.newProps) {
					grantProps = callbackResult.newProps;
					grantPropsChanged = true;
					if (!callbackResult.accessTokenProps) accessTokenProps = callbackResult.newProps;
				}
				if (callbackResult.accessTokenProps) accessTokenProps = callbackResult.accessTokenProps;
				if (callbackResult.accessTokenTTL !== void 0) accessTokenTTL = callbackResult.accessTokenTTL;
				if (callbackResult.refreshTokenIdleTTL !== void 0) {
					if (!isValidAccessTokenTTL(callbackResult.refreshTokenIdleTTL)) return this.createErrorResponse("invalid_request", { description: `refreshTokenIdleTTL must be an integer of at least ${KV_MIN_EXPIRATION_TTL_SECONDS} seconds` }, {
						category: "refresh-token-grant",
						reason: "refresh_token_idle_ttl_invalid"
					});
					refreshTokenIdleTTL = callbackResult.refreshTokenIdleTTL;
				}
				if (callbackResult.accessTokenScope) tokenScopes = this.downscope(callbackResult.accessTokenScope, grantData.scope);
			}
			if (grantPropsChanged) {
				const grantResult = await encryptProps(grantProps);
				grantData.encryptedProps = grantResult.encryptedData;
				if (grantResult.key !== encryptionKey) {
					grantEncryptionKey = grantResult.key;
					wrappedKeyToUse = await wrapKeyWithToken(refreshToken, grantEncryptionKey);
				} else grantEncryptionKey = grantResult.key;
			}
			if (accessTokenProps !== grantProps) {
				const tokenResult = await encryptProps(accessTokenProps);
				encryptedAccessTokenProps = tokenResult.encryptedData;
				accessTokenEncryptionKey = tokenResult.key;
			} else {
				encryptedAccessTokenProps = grantData.encryptedProps;
				accessTokenEncryptionKey = grantEncryptionKey;
			}
		}
		const now = Math.floor(Date.now() / 1e3);
		if (grantData.expiresAt !== void 0 && grantData.expiresAt - now < KV_MIN_EXPIRATION_TTL_SECONDS) return this.createErrorResponse("invalid_grant", { description: "Refresh token has expired" }, {
			category: "refresh-token-grant",
			reason: "refresh_token_expired"
		});
		if (refreshTokenIdleTTL !== void 0) grantData.expiresAt = now + refreshTokenIdleTTL;
		if (grantData.expiresAt !== void 0) {
			const remainingRefreshTokenLifetime = grantData.expiresAt - now;
			if (remainingRefreshTokenLifetime > 0) accessTokenTTL = Math.min(accessTokenTTL, remainingRefreshTokenLifetime);
		}
		if (!isValidAccessTokenTTL(accessTokenTTL)) return this.createErrorResponse("invalid_request", { description: "Requested token lifetime must be at least 60 seconds" }, {
			category: "refresh-token-grant",
			reason: "requested_ttl_too_short"
		});
		const accessTokenExpiresAt = now + accessTokenTTL;
		const accessTokenWrappedKey = await wrapKeyWithToken(newAccessToken, accessTokenEncryptionKey);
		const newRefreshToken = `${userId}:${grantId}:${generateRandomString(TOKEN_LENGTH)}`;
		const newRefreshTokenId = await generateTokenId(newRefreshToken);
		const newRefreshTokenWrappedKey = await wrapKeyWithToken(newRefreshToken, grantEncryptionKey);
		grantData.previousRefreshTokenId = providedTokenHash;
		grantData.previousRefreshTokenWrappedKey = wrappedKeyToUse;
		grantData.refreshTokenId = newRefreshTokenId;
		grantData.refreshTokenWrappedKey = newRefreshTokenWrappedKey;
		if (resourceResolution.grantResourceBackfill) grantData.resource = resourceResolution.grantResourceBackfill;
		await this.saveGrantWithTTL(env, grantKey, grantData, now);
		const accessTokenData = {
			id: accessTokenId,
			grantId,
			userId,
			createdAt: now,
			expiresAt: accessTokenExpiresAt,
			audience,
			scope: tokenScopes,
			wrappedEncryptionKey: accessTokenWrappedKey,
			grant: {
				clientId: grantData.clientId,
				scope: grantData.scope,
				encryptedProps: encryptedAccessTokenProps
			}
		};
		try {
			await env.OAUTH_KV.put(`token:${userId}:${grantId}:${accessTokenId}`, JSON.stringify(accessTokenData), { expirationTtl: accessTokenTTL });
		} catch (error) {
			this.throwRetryableTokenStorageErrorIfKvRateLimited(error);
			throw error;
		}
		const tokenResponse = {
			access_token: newAccessToken,
			token_type: "bearer",
			expires_in: accessTokenTTL,
			refresh_token: newRefreshToken,
			scope: tokenScopes.join(" "),
			resource: audience
		};
		return new Response(JSON.stringify(tokenResponse), { headers: {
			"Content-Type": "application/json",
			...NO_CACHE_HEADERS
		} });
	}
	/**
	* Core token exchange logic (RFC 8693)
	* Performs the actual token exchange operation
	* This method is not private because `OAuthHelpers` needs to call it. Note that since
	* `OAuthProviderImpl` is not exposed outside this module, this is still effectively
	* module-private.
	* @param subjectToken - The subject token to exchange
	* @param requestedScopes - Optional requested scopes, limited to the subject token's scopes
	* @param requestedResource - Optional resource/audience; when present, it must match the configured canonical resource
	* @param expiresIn - Optional TTL override in seconds
	* @param clientInfo - The client making the exchange request
	* @param env - Cloudflare Worker environment variables
	* @returns Promise resolving to token response
	* @throws OAuthError with OAuth error code and description
	*/
	async exchangeToken(subjectToken, requestedScopes, requestedResource, expiresIn, clientInfo, env) {
		const tokenSummary = await this.unwrapToken(subjectToken, env);
		if (!tokenSummary) throw new OAuthError("invalid_request", {
			description: "Invalid or expired subject token",
			internal: {
				category: "token-exchange-grant",
				reason: "subject_token_invalid"
			}
		});
		const grantKey = `grant:${tokenSummary.userId}:${tokenSummary.grantId}`;
		const grantData = await env.OAUTH_KV.get(grantKey, { type: "json" });
		if (!grantData) throw new OAuthError("invalid_request", {
			description: "Grant not found",
			internal: {
				category: "token-exchange-grant",
				reason: "grant_not_found"
			}
		});
		const crossClientExchange = grantData.clientId !== clientInfo.clientId;
		const crossClientRejection = () => new OAuthError("invalid_request", {
			description: "The subject token was issued to a different client",
			internal: {
				category: "token-exchange-grant",
				reason: "cross_client_subject_token"
			}
		});
		if (crossClientExchange && !this.options.tokenExchangeCallback) throw crossClientRejection();
		let tokenScopes = this.downscope(requestedScopes, tokenSummary.scope);
		if (grantsNoneOfTheRequestedScopes(requestedScopes, tokenScopes)) throw new OAuthError("invalid_scope", {
			description: "None of the requested scopes were granted",
			internal: {
				category: "token-exchange-grant",
				reason: "scope_not_granted"
			}
		});
		const newAudience = this.resolveTokenExchangeResource(requestedResource, tokenSummary.audience);
		const now = Math.floor(Date.now() / 1e3);
		const subjectTokenRemainingLifetime = tokenSummary.expiresAt - now;
		if (subjectTokenRemainingLifetime < KV_MIN_EXPIRATION_TTL_SECONDS) throw new OAuthError("invalid_request", {
			description: "Subject token is too close to expiry to exchange",
			internal: {
				category: "token-exchange-grant",
				reason: "subject_token_near_expiry"
			}
		});
		let accessTokenTTL = this.options.accessTokenTTL ?? DEFAULT_ACCESS_TOKEN_TTL;
		if (expiresIn !== void 0) {
			if (expiresIn <= 0) throw new OAuthError("invalid_request", {
				description: "Invalid expires_in parameter",
				internal: {
					category: "token-exchange-grant",
					reason: "expires_in_invalid"
				}
			});
			accessTokenTTL = Math.min(expiresIn, subjectTokenRemainingLifetime);
		} else accessTokenTTL = Math.min(accessTokenTTL, subjectTokenRemainingLifetime);
		const subjectTokenData = await env.OAUTH_KV.get(`token:${tokenSummary.userId}:${tokenSummary.grantId}:${tokenSummary.id}`, { type: "json" });
		if (!subjectTokenData) throw new OAuthError("invalid_request", {
			description: "Subject token data not found",
			internal: {
				category: "token-exchange-grant",
				reason: "subject_token_data_missing"
			}
		});
		const encryptionKey = await unwrapKeyWithToken(subjectToken, subjectTokenData.wrappedEncryptionKey);
		let accessTokenEncryptionKey = encryptionKey;
		let encryptedAccessTokenProps = subjectTokenData.grant.encryptedProps;
		if (this.options.tokenExchangeCallback) {
			const decryptedProps = await decryptProps(encryptionKey, subjectTokenData.grant.encryptedProps);
			const callbackOptions = {
				grantType: GrantType.TOKEN_EXCHANGE,
				clientId: clientInfo.clientId,
				subjectClientId: grantData.clientId,
				userId: tokenSummary.userId,
				grantId: tokenSummary.grantId,
				scope: tokenSummary.grant.scope,
				requestedScope: tokenScopes,
				resource: newAudience,
				props: decryptedProps
			};
			const callbackResult = await this.callTokenExchangeCallback(callbackOptions, env);
			if (crossClientExchange && callbackResult?.allowCrossClientExchange !== true) throw crossClientRejection();
			if (callbackResult) {
				let accessTokenProps = decryptedProps;
				if (callbackResult.newProps) {
					if (!callbackResult.accessTokenProps) accessTokenProps = callbackResult.newProps;
				}
				if (callbackResult.accessTokenProps) accessTokenProps = callbackResult.accessTokenProps;
				if (callbackResult.accessTokenTTL !== void 0) accessTokenTTL = Math.min(callbackResult.accessTokenTTL, subjectTokenRemainingLifetime);
				if (accessTokenProps !== decryptedProps) {
					const tokenResult = await encryptProps(accessTokenProps);
					encryptedAccessTokenProps = tokenResult.encryptedData;
					accessTokenEncryptionKey = tokenResult.key;
				}
				if (callbackResult.accessTokenScope) tokenScopes = this.downscope(callbackResult.accessTokenScope, tokenSummary.scope);
			}
		}
		if (!isValidAccessTokenTTL(accessTokenTTL)) throw new OAuthError("invalid_request", {
			description: "Requested token lifetime must be at least 60 seconds",
			internal: {
				category: "token-exchange-grant",
				reason: "requested_ttl_too_short"
			}
		});
		return {
			access_token: await this.createAccessToken({
				userId: tokenSummary.userId,
				grantId: tokenSummary.grantId,
				clientId: clientInfo.clientId,
				scope: tokenScopes,
				encryptedProps: encryptedAccessTokenProps,
				encryptionKey: accessTokenEncryptionKey,
				expiresIn: accessTokenTTL,
				audience: newAudience,
				env
			}),
			issued_token_type: "urn:ietf:params:oauth:token-type:access_token",
			token_type: "bearer",
			expires_in: accessTokenTTL,
			scope: tokenScopes.join(" "),
			resource: newAudience
		};
	}
	/**
	* Handles OAuth 2.0 token exchange requests (RFC 8693)
	* Exchanges an existing access token for a new one with modified characteristics
	* @param body - The parsed request body
	* @param clientInfo - The authenticated client information
	* @param env - Cloudflare Worker environment variables
	* @returns Response with new token data or error
	*/
	async handleTokenExchangeGrant(body, clientInfo, env) {
		const subjectToken = body.subject_token;
		const subjectTokenType = body.subject_token_type;
		const requestedTokenType = body.requested_token_type || "urn:ietf:params:oauth:token-type:access_token";
		const requestedScope = body.scope;
		const requestedResource = body.resource;
		if (!subjectToken) return this.createErrorResponse("invalid_request", { description: "subject_token is required" }, {
			category: "token-exchange-grant",
			reason: "subject_token_missing"
		});
		if (!subjectTokenType) return this.createErrorResponse("invalid_request", { description: "subject_token_type is required" }, {
			category: "token-exchange-grant",
			reason: "subject_token_type_missing"
		});
		if (subjectTokenType !== "urn:ietf:params:oauth:token-type:access_token") return this.createErrorResponse("invalid_request", { description: "Only access_token subject_token_type is supported" }, {
			category: "token-exchange-grant",
			reason: "subject_token_type_unsupported"
		});
		if (requestedTokenType !== "urn:ietf:params:oauth:token-type:access_token") return this.createErrorResponse("invalid_request", { description: "Only access_token requested_token_type is supported" }, {
			category: "token-exchange-grant",
			reason: "requested_token_type_unsupported"
		});
		let requestedScopes;
		if (requestedScope) if (typeof requestedScope === "string") requestedScopes = requestedScope.split(" ").filter(Boolean);
		else if (Array.isArray(requestedScope)) requestedScopes = requestedScope;
		else return this.createErrorResponse("invalid_request", { description: "Invalid scope parameter format" }, {
			category: "token-exchange-grant",
			reason: "scope_malformed"
		});
		let expiresIn;
		if (body.expires_in !== void 0) {
			const requestedTTL = parseInt(body.expires_in, 10);
			if (isNaN(requestedTTL) || requestedTTL <= 0) return this.createErrorResponse("invalid_request", { description: "Invalid expires_in parameter" }, {
				category: "token-exchange-grant",
				reason: "expires_in_invalid"
			});
			expiresIn = requestedTTL;
		}
		try {
			const tokenResponse = await this.exchangeToken(subjectToken, requestedScopes, requestedResource, expiresIn, clientInfo, env);
			return new Response(JSON.stringify(tokenResponse), { headers: {
				"Content-Type": "application/json",
				...NO_CACHE_HEADERS
			} });
		} catch (error) {
			const response = this.createOAuthErrorResponse(error);
			if (response) return response;
			throw error;
		}
	}
	/**
	* Handles the MCP Enterprise-Managed Authorization JWT-bearer grant.
	*
	* Acts as a thin shell around `runEmaPipeline`: gate non-EMA traffic, run
	* the pipeline, translate the typed `EmaValidationError` Result back to a
	* standard OAuth wire response. All validation logic lives in pure
	* functions in `src/ema/`.
	*/
	async handleJwtBearerGrant(body, clientInfo, clientAuthMethod, env, requestUrl, request) {
		const enterpriseOptions = this.options.enterpriseManagedAuthorization;
		if (!enterpriseOptions) return this.createErrorResponse("unsupported_grant_type", { description: "Grant type not supported" }, {
			category: "enterprise-managed-authorization",
			reason: "grant_disabled"
		});
		if (clientAuthMethod === "none" && !enterpriseOptions.allowPublicClients) return this.createErrorResponse("invalid_client", {
			description: "Enterprise-managed authorization requires client authentication",
			statusCode: 401
		}, {
			category: "enterprise-managed-authorization",
			reason: "client_authentication_required"
		});
		const result = await this.runEmaPipeline({
			body,
			clientInfo,
			env,
			requestUrl,
			request,
			enterpriseOptions
		});
		if (!result.ok) {
			const wire = emaErrorToWire(result.error);
			return this.createErrorResponse(wire.code, { description: wire.message }, {
				category: "enterprise-managed-authorization",
				reason: result.error.reason,
				detail: result.error
			});
		}
		return new Response(JSON.stringify(result.value), { headers: {
			"Content-Type": "application/json",
			...NO_CACHE_HEADERS
		} });
	}
	/**
	* Runs the full EMA token-request pipeline as a chain of pure validators
	* and adapter calls. Each step short-circuits on the first failure.
	*
	* Sequence:
	*   parse → validate header → trust issuer → fetch JWKS → select key →
	*   verify signature → validate claims → record jti → parse scope →
	*   run mapper → validate mapper result → compute TTL → mint token.
	*/
	async runEmaPipeline(args) {
		const { body, clientInfo, env, requestUrl, request, enterpriseOptions } = args;
		const { jwksProvider, jtiStore } = this;
		if (!jwksProvider || !jtiStore) throw new Error("EMA pipeline invoked without configured adapters");
		const requestedResource = body.resource === void 0 ? void 0 : this.resolveNewTokenResource(body.resource);
		const now = Math.floor(Date.now() / 1e3);
		const clockSkewSeconds = enterpriseOptions.clockSkewSeconds ?? EMA_DEFAULT_CLOCK_SKEW_SECONDS;
		const parsed = parseIdJag(body.assertion, EMA_MAX_JWT_BYTES);
		if (!parsed.ok) return parsed;
		const header = validateIdJagHeader(parsed.value.header, EMA_ID_JAG_JWT_TYPE, EMA_SUPPORTED_JWT_ALGORITHMS);
		if (!header.ok) return header;
		const alg = header.value.alg;
		const trustedIssuer = await resolveTrustedIssuer({
			iss: parsed.value.rawClaims.iss,
			alg,
			resolver: enterpriseOptions.trustedIssuers,
			env,
			request,
			clientInfo
		});
		if (!trustedIssuer.ok) return trustedIssuer;
		if (!isJwtAlgorithmAvailable(alg)) return err({
			reason: "alg_unavailable",
			alg
		});
		const verified = await this.verifyAssertionSignature({
			parsed: parsed.value,
			header: header.value,
			trustedIssuer: trustedIssuer.value,
			jwksProvider,
			now
		});
		if (!verified.ok) return verified;
		const claims = validateIdJagClaims({
			rawClaims: parsed.value.rawClaims,
			trustedIssuer: trustedIssuer.value,
			expectedAudience: trustedIssuer.value.audience ?? this.getAuthorizationServerIssuer(requestUrl),
			clientId: clientInfo.clientId,
			configuredResource: requestedResource ?? ((claimResources) => this.resolveEmaClaimResource(claimResources)),
			now,
			clockSkewSeconds,
			maxAssertionLifetimeSeconds: enterpriseOptions.maxAssertionLifetimeSeconds ?? EMA_DEFAULT_MAX_ASSERTION_LIFETIME_SECONDS
		});
		if (!claims.ok) return claims;
		const configuredResource = claims.value.configuredResource;
		if (claims.value.ignoredClaims.length > 0) console.warn(`Enterprise-managed authorization: ignored malformed ID-JAG claims from ${claims.value.claims.iss}: ${claims.value.ignoredClaims.join(", ")}. The token was issued without them; ask the IdP to send the types the ID-JAG specification defines.`);
		const parsedScope = parseEmaScopeParam(body.scope, claims.value.assertionScopes);
		if (!parsedScope.ok) return parsedScope;
		const requestedScope = {
			...parsedScope,
			value: this.limitToSupportedScopes(parsedScope.value)
		};
		const named = parseEmaScopeParam(body.scope, []);
		if (named.ok && named.value.length > 0 && requestedScope.value.length === 0) return err({
			reason: "scope_not_granted",
			requested: named.value
		});
		const markNow = Math.floor(Date.now() / 1e3);
		const replay = await jtiStore.markUsed({
			issuer: claims.value.claims.iss,
			jti: claims.value.claims.jti,
			exp: claims.value.claims.exp + clockSkewSeconds,
			now: markNow,
			env
		});
		if (!replay.ok) return replay;
		let mapperOutput;
		try {
			mapperOutput = await enterpriseOptions.mapClaims({
				claims: claims.value.claims,
				clientInfo,
				resource: configuredResource,
				requestedScope: requestedScope.value,
				request: args.request,
				env
			});
		} catch {
			return err({ reason: "mapper_threw" });
		}
		const mapped = validateEmaMapperResult(mapperOutput);
		if (!mapped.ok) return mapped;
		const issueNow = Math.floor(Date.now() / 1e3);
		const ttl = computeEmaAccessTokenTTL({
			configuredDefaultSeconds: this.options.accessTokenTTL ?? DEFAULT_ACCESS_TOKEN_TTL,
			assertionExp: claims.value.claims.exp,
			mapperTtl: mapped.value.accessTokenTTL,
			now: issueNow,
			clockSkewSeconds,
			minTtlSeconds: KV_MIN_EXPIRATION_TTL_SECONDS
		});
		if (!ttl.ok) return ttl;
		const issued = await this.issueEmaAccessToken({
			clientId: clientInfo.clientId,
			userId: mapped.value.userId,
			mapperScope: mapped.value.scope,
			mapperProps: mapped.value.props,
			mapperMetadata: mapped.value.metadata,
			assertionScopes: claims.value.assertionScopes,
			resource: configuredResource,
			accessTokenTTLSeconds: ttl.value,
			env,
			now: issueNow
		});
		if (enterpriseOptions.onTokenIssued) {
			try {
				await enterpriseOptions.onTokenIssued({
					claims: claims.value.claims,
					clientInfo,
					userId: mapped.value.userId,
					grantId: issued.grantId,
					resource: configuredResource,
					scope: issued.scope,
					expiresIn: ttl.value,
					request,
					env
				});
			} catch (error) {
				if (error instanceof OAuthError) {
					const wrapped = /* @__PURE__ */ new Error(`enterpriseManagedAuthorization.onTokenIssued threw: ${error.message}`);
					wrapped.cause = error;
					throw wrapped;
				}
				throw error;
			}
			const remaining = issueNow + ttl.value - Math.floor(Date.now() / 1e3);
			if (remaining <= 0) throw new Error("enterpriseManagedAuthorization.onTokenIssued outlasted the access token it was given");
			return ok({
				...issued.response,
				expires_in: remaining
			});
		}
		return ok(issued.response);
	}
	/**
	* Verifies the ID-JAG signature against the trusted issuer's JWKS. A missing key, or a key
	* that no longer verifies, may mean the IdP rotated keys since the set was cached (possibly
	* reusing a `kid`), so it force-refreshes once. The fetcher's cool-down bounds how often a
	* stream of bad assertions can make this server fetch the IdP's JWKS.
	*/
	async verifyAssertionSignature(args) {
		const alg = args.header.alg;
		const { jwksProvider } = args;
		const verifyWith = async (jwks) => {
			const jwk = selectJwk(jwks, alg, args.header.kid);
			if (!jwk.ok) return jwk;
			return await verifyIdJagSignature({
				alg,
				jwk: jwk.value,
				signingInput: args.parsed.signingInput,
				signature: args.parsed.signature
			}) ? ok(void 0) : err({ reason: "signature_failed" });
		};
		const initialJwks = await jwksProvider.fetch(args.trustedIssuer, {
			forceRefresh: false,
			now: args.now
		});
		if (!initialJwks.ok) return initialJwks;
		const initial = await verifyWith(initialJwks.value);
		if (initial.ok) return initial;
		const refreshed = await jwksProvider.fetch(args.trustedIssuer, {
			forceRefresh: true,
			now: args.now
		});
		if (!refreshed.ok) return refreshed;
		if (refreshed.value === initialJwks.value) return initial;
		return verifyWith(refreshed.value);
	}
	/**
	* Picks the configured resource an ID-JAG's verified `resource` claim names when the request
	* omits `resource`. A claim naming several configured resources throws `invalid_target`, even
	* when one of them is the default: the client has to say which it wants. With no claim, or one
	* naming no configured resource, it falls back to the default resource, which throws
	* `invalid_target` when there is none.
	*
	* Entries match exactly, as `validateIdJagClaims` will require. The looser lookup a client's
	* `resource` parameter gets, which also maps a URL with extra query parameters to the resource
	* covering it, would count entries the validator then refuses.
	*/
	resolveEmaClaimResource(claimResources) {
		const named = /* @__PURE__ */ new Set();
		for (const entry of claimResources ?? []) {
			const configured = this.findConfiguredResource(entry);
			if (configured) named.add(configured);
		}
		if (named.size === 1) return [...named][0];
		if (named.size > 1) throw new OAuthError("invalid_target", {
			description: "The assertion names several resources; the resource parameter must choose one",
			internal: {
				category: "resource-indicator",
				reason: "resource_ambiguous"
			}
		});
		return this.resolveNewTokenResource(void 0);
	}
	/**
	* Mints the access token for an authorized EMA request.
	*
	* Uses the same grant + access-token machinery as the authorization-code
	* grant: encrypt the props, persist the grant under `grant:userId:grantId`,
	* and create an opaque access token bound to the resource as audience.
	*/
	async issueEmaAccessToken(args) {
		const tokenScopes = this.limitToSupportedScopes(args.assertionScopes.length > 0 ? this.downscope(args.mapperScope, args.assertionScopes) : args.mapperScope);
		const grantId = generateRandomString(16);
		const { encryptedData, key: encryptionKey } = await encryptProps(args.mapperProps);
		const grant = {
			id: grantId,
			clientId: args.clientId,
			userId: args.userId,
			scope: tokenScopes,
			metadata: args.mapperMetadata ?? null,
			encryptedProps: encryptedData,
			createdAt: args.now,
			expiresAt: args.now + args.accessTokenTTLSeconds,
			resource: args.resource
		};
		await this.saveGrantWithTTL(args.env, `grant:${args.userId}:${grantId}`, grant, args.now);
		return {
			grantId,
			scope: tokenScopes,
			response: {
				access_token: await this.createAccessToken({
					userId: args.userId,
					grantId,
					clientId: args.clientId,
					scope: tokenScopes,
					encryptedProps: encryptedData,
					encryptionKey,
					expiresIn: args.accessTokenTTLSeconds,
					audience: args.resource,
					env: args.env
				}),
				token_type: "bearer",
				expires_in: args.accessTokenTTLSeconds,
				scope: tokenScopes.join(" "),
				resource: args.resource
			}
		};
	}
	/**
	* Handles an RFC 7009 revocation request from an authenticated client.
	* - Access tokens: Revokes only the specific token
	* - Refresh tokens: Revokes the entire grant (access + refresh tokens)
	* Per RFC 7009 §2.1, the server MUST verify the token was issued to the client making the request.
	* @param body - The parsed request body containing token parameter
	* @param clientInfo - The authenticated client information
	* @param env - Cloudflare Worker environment variables
	* @returns Response confirming revocation or error
	*/
	async revokeToken(body, clientInfo, env) {
		const token = body.token;
		const tokenTypeHint = body.token_type_hint;
		if (!token) return this.createErrorResponse("invalid_request", { description: "Token parameter is required" }, {
			category: "token-revocation",
			reason: "token_missing"
		});
		const tokenParts = token.split(":");
		if (tokenParts.length !== 3) return new Response("", { status: 200 });
		const [userId, grantId, _] = tokenParts;
		const tokenId = await generateTokenId(token);
		if (tokenTypeHint === "refresh_token") {
			if (await this.revokeRefreshIfOwned(tokenId, userId, grantId, clientInfo, env)) return new Response("", { status: 200 });
			if (await this.revokeAccessIfOwned(tokenId, userId, grantId, clientInfo, env)) return new Response("", { status: 200 });
		} else {
			if (await this.revokeAccessIfOwned(tokenId, userId, grantId, clientInfo, env)) return new Response("", { status: 200 });
			if (await this.revokeRefreshIfOwned(tokenId, userId, grantId, clientInfo, env)) return new Response("", { status: 200 });
		}
		return new Response("", { status: 200 });
	}
	/** Revoke an access token if it exists and belongs to the requesting client. */
	async revokeAccessIfOwned(tokenId, userId, grantId, clientInfo, env) {
		const tokenData = await env.OAUTH_KV.get(`token:${userId}:${grantId}:${tokenId}`, { type: "json" });
		if (!tokenData) return false;
		const tokenClientId = tokenData.grant?.clientId;
		if (tokenClientId !== void 0) {
			if (tokenClientId !== clientInfo.clientId) return false;
		} else if ((await env.OAUTH_KV.get(`grant:${userId}:${grantId}`, { type: "json" }))?.clientId !== clientInfo.clientId) return false;
		await this.revokeSpecificAccessToken(tokenId, userId, grantId, env);
		return true;
	}
	/** Revoke a refresh token (and its grant) if it exists and belongs to the requesting client. */
	async revokeRefreshIfOwned(tokenId, userId, grantId, clientInfo, env) {
		const grantData = await env.OAUTH_KV.get(`grant:${userId}:${grantId}`, { type: "json" });
		if (!grantData) return false;
		if (!(grantData.refreshTokenId === tokenId || grantData.previousRefreshTokenId === tokenId)) return false;
		if (grantData.clientId !== clientInfo.clientId) return false;
		await this.createOAuthHelpers(env).revokeGrant(grantId, userId);
		return true;
	}
	/**
	* Revokes a specific access token without affecting the refresh token
	* @param tokenId - The hashed token ID
	* @param userId - The user ID extracted from the token
	* @param grantId - The grant ID extracted from the token
	* @param env - Cloudflare Worker environment variables
	*/
	async revokeSpecificAccessToken(tokenId, userId, grantId, env) {
		const tokenKey = `token:${userId}:${grantId}:${tokenId}`;
		await env.OAUTH_KV.delete(tokenKey);
	}
	/**
	* Handles the dynamic client registration endpoint (RFC 7591)
	* @param request - The HTTP request
	* @param env - Cloudflare Worker environment variables
	* @returns Response with client registration data or error
	*/
	async handleClientRegistration(request, env) {
		if (!this.options.clientRegistrationEndpoint) return this.createErrorResponse("not_implemented", {
			description: "Client registration is not enabled",
			statusCode: 501
		}, {
			category: "client-registration",
			reason: "registration_disabled"
		});
		if (request.method !== "POST") return this.createErrorResponse("invalid_request", {
			description: "Method not allowed",
			statusCode: 405,
			headers: { Allow: "POST, OPTIONS" }
		}, {
			category: "client-registration",
			reason: "method_not_allowed"
		});
		if (parseInt(request.headers.get("Content-Length") || "0", 10) > 1048576) return this.createErrorResponse("invalid_request", {
			description: "Request payload too large, must be under 1 MiB",
			statusCode: 413
		}, {
			category: "client-registration",
			reason: "declared_payload_too_large"
		});
		const callbackRequest = request.clone();
		let parsedJson;
		try {
			const text = await readTextWithLimit(request, 1048576);
			if (text === void 0) {
				callbackRequest.body?.cancel().catch(() => void 0);
				return this.createErrorResponse("invalid_request", {
					description: "Request payload too large, must be under 1 MiB",
					statusCode: 413
				}, {
					category: "client-registration",
					reason: "payload_too_large"
				});
			}
			parsedJson = JSON.parse(text);
		} catch {
			return this.createErrorResponse("invalid_request", {
				description: "Invalid JSON payload",
				statusCode: 400
			}, {
				category: "client-registration",
				reason: "json_malformed"
			});
		}
		let clientMetadata;
		let metadata;
		try {
			clientMetadata = requireJsonObject(parsedJson);
			const capabilities = this.options.disallowPublicClientRegistration ? {
				...this.serverCapabilities,
				tokenEndpointAuthMethods: this.serverCapabilities.tokenEndpointAuthMethods.filter((method) => method !== "none")
			} : this.serverCapabilities;
			metadata = resolveDynamicClientRegistrationMetadata(clientMetadata, capabilities);
		} catch (error) {
			if (this.options.disallowPublicClientRegistration && wouldRegisterPublicClient(clientMetadata, this.serverCapabilities)) return this.createErrorResponse("invalid_client_metadata", { description: "Public client registration is not allowed" }, {
				category: "client-registration",
				reason: "public_client_forbidden"
			});
			return this.createErrorResponse("invalid_client_metadata", { description: error instanceof Error ? error.message : "Invalid client metadata" }, {
				category: "client-registration",
				reason: "metadata_invalid",
				detail: error
			});
		}
		const authMethod = metadata.tokenEndpointAuthMethod;
		const isPublicClient = authMethod === "none";
		const clientId = generateRandomString(16);
		let clientSecret;
		let hashedSecret;
		if (!isPublicClient) {
			clientSecret = generateRandomString(32);
			hashedSecret = await hashSecret(clientSecret);
		}
		const clientInfo = {
			clientId,
			redirectUris: metadata.redirectUris,
			clientName: metadata.clientName,
			logoUri: metadata.logoUri,
			clientUri: metadata.clientUri,
			policyUri: metadata.policyUri,
			tosUri: metadata.tosUri,
			jwksUri: metadata.jwksUri,
			i18n: metadata.i18n,
			contacts: metadata.contacts,
			grantTypes: metadata.grantTypes,
			responseTypes: metadata.responseTypes,
			registrationDate: Math.floor(Date.now() / 1e3),
			tokenEndpointAuthMethod: authMethod,
			...metadata.authMethodExplicit ? { authMethodExplicit: true } : {},
			...!isPublicClient && hashedSecret ? { clientSecret: hashedSecret } : {}
		};
		if (this.options.clientRegistrationCallback) {
			let callbackResult;
			try {
				callbackResult = await Promise.resolve(this.options.clientRegistrationCallback({
					clientMetadata,
					request: callbackRequest
				}));
			} catch (error) {
				return this.createErrorResponse("server_error", {
					description: "Client registration callback failed",
					statusCode: 500
				}, {
					category: "client-registration",
					reason: "callback_failed",
					detail: error
				});
			}
			if (callbackResult !== void 0) return this.createErrorResponse(callbackResult.code || "invalid_client_metadata", {
				description: callbackResult.description || "Client registration denied",
				statusCode: callbackResult.status ?? 400
			}, {
				category: "client-registration",
				reason: "callback_denied",
				detail: callbackResult
			});
		}
		await this.putRegisteredClient(env, clientInfo, clientInfo.registrationDate);
		const response = {
			client_id: clientInfo.clientId,
			redirect_uris: clientInfo.redirectUris,
			client_name: clientInfo.clientName,
			logo_uri: clientInfo.logoUri,
			client_uri: clientInfo.clientUri,
			policy_uri: clientInfo.policyUri,
			tos_uri: clientInfo.tosUri,
			jwks_uri: clientInfo.jwksUri,
			contacts: clientInfo.contacts,
			grant_types: clientInfo.grantTypes,
			response_types: clientInfo.responseTypes,
			token_endpoint_auth_method: clientInfo.tokenEndpointAuthMethod,
			client_id_issued_at: clientInfo.registrationDate
		};
		if (clientInfo.i18n) {
			for (const [key, value] of Object.entries(clientInfo.i18n)) if (!(key in response)) response[key] = value;
		}
		if (clientSecret) {
			response.client_secret = clientSecret;
			response.client_secret_expires_at = this.options.clientRegistrationTTL !== void 0 && clientInfo.registrationDate ? clientInfo.registrationDate + this.options.clientRegistrationTTL : 0;
			response.client_secret_issued_at = clientInfo.registrationDate;
		}
		return new Response(JSON.stringify(response), {
			status: 201,
			headers: {
				"Content-Type": "application/json",
				...NO_CACHE_HEADERS
			}
		});
	}
	/**
	* Handles API requests by validating the access token and calling the API handler
	* @param request - The HTTP request
	* @param env - Cloudflare Worker environment variables
	* @param ctx - Cloudflare Worker execution context
	* @returns Response from the API handler or error
	*/
	async handleApiRequest(request, env, ctx, apiRoute) {
		const url = new URL(request.url);
		const { resourceServer } = apiRoute;
		const configuredResource = resourceServer.resourceMetadata.resource;
		const externalTokenResolver = resourceServer.resolveExternalToken;
		const resourceMetadataUrl = this.getResourceMetadataUrlForRequest(url, resourceServer);
		const challenge = (error, description, scopes = []) => this.buildWwwAuthenticateHeader(resourceMetadataUrl, error, description, scopes, resourceServer);
		const authHeader = request.headers.get("Authorization");
		const bearerMatch = authHeader ? /^Bearer[\t ]+([^\s,]+)$/i.exec(authHeader) : null;
		if (!bearerMatch) return new Response(null, {
			status: 401,
			headers: {
				...NO_CACHE_HEADERS,
				"WWW-Authenticate": challenge()
			}
		});
		const accessToken = bearerMatch[1];
		const parts = accessToken.split(":");
		const isPossiblyInternalFormat = parts.length === 3;
		let tokenData = null;
		let userId = "";
		let grantId = "";
		if (isPossiblyInternalFormat) {
			[userId, grantId] = parts;
			const id = await generateTokenId(accessToken);
			tokenData = await env.OAUTH_KV.get(`token:${userId}:${grantId}:${id}`, { type: "json" });
		}
		if (!tokenData && (!externalTokenResolver || isIssuedTokenFormat(accessToken))) return this.createErrorResponse("invalid_token", {
			description: "Invalid access token",
			statusCode: 401,
			headers: { "WWW-Authenticate": challenge("invalid_token") }
		}, {
			category: "protected-resource",
			reason: "token_not_found"
		});
		if (tokenData) {
			const tokenAudience = this.resolveStoredTokenAudience(tokenData.audience);
			if (!isExactResource(tokenAudience, configuredResource)) return this.createErrorResponse("invalid_token", {
				description: "Access token is not bound to the configured resource",
				statusCode: 401,
				headers: { "WWW-Authenticate": challenge("invalid_token") }
			}, {
				category: "protected-resource",
				reason: "token_audience_unbound"
			});
			const now = Math.floor(Date.now() / 1e3);
			if (tokenData.expiresAt < now) return this.createErrorResponse("invalid_token", {
				description: "Access token expired",
				statusCode: 401,
				headers: { "WWW-Authenticate": challenge("invalid_token") }
			}, {
				category: "protected-resource",
				reason: "token_expired"
			});
			if (tokenAudience) {
				const requestUrl = new URL(request.url);
				const resourceServer$1 = `${requestUrl.protocol}//${requestUrl.host}${requestUrl.pathname}${requestUrl.search}`;
				if (!(Array.isArray(tokenAudience) ? tokenAudience : [tokenAudience]).some((aud) => audienceMatches(resourceServer$1, aud))) return this.createErrorResponse("invalid_token", {
					description: "Token audience does not match resource server",
					statusCode: 401,
					headers: { "WWW-Authenticate": challenge("invalid_token", "Invalid audience") }
				}, {
					category: "protected-resource",
					reason: "audience_mismatch"
				});
			}
			ctx.props = await decryptProps(await unwrapKeyWithToken(accessToken, tokenData.wrappedEncryptionKey), tokenData.grant.encryptedProps);
			ctx.auth = {
				token: accessToken,
				audience: configuredResource,
				expiresAt: tokenData.expiresAt,
				scope: [...tokenData.scope || tokenData.grant.scope],
				userId: tokenData.userId,
				clientId: tokenData.grant.clientId
			};
		} else if (externalTokenResolver) {
			let ext;
			try {
				ext = await externalTokenResolver({
					token: accessToken,
					request,
					env
				});
			} catch (error) {
				const response = this.createExternalTokenErrorResponse(error, resourceMetadataUrl, resourceServer);
				if (response) return response;
				throw error;
			}
			if (!ext) return this.createErrorResponse("invalid_token", {
				description: "Invalid access token",
				statusCode: 401,
				headers: { "WWW-Authenticate": challenge("invalid_token") }
			}, {
				category: "protected-resource",
				reason: "external_token_rejected"
			});
			if (typeof ext.audience !== "string" || !isExactResource(ext.audience, configuredResource)) return this.createErrorResponse("invalid_token", {
				description: "External access token is not bound to the configured resource",
				statusCode: 401,
				headers: { "WWW-Authenticate": challenge("invalid_token") }
			}, {
				category: "protected-resource",
				reason: "external_audience_unbound"
			});
			if (ext.audience) {
				const requestUrl = new URL(request.url);
				const resourceServer$1 = `${requestUrl.protocol}//${requestUrl.host}${requestUrl.pathname}${requestUrl.search}`;
				if (!(Array.isArray(ext.audience) ? ext.audience : [ext.audience]).some((aud) => audienceMatches(resourceServer$1, aud))) return this.createErrorResponse("invalid_token", {
					description: "Token audience does not match resource server",
					statusCode: 401,
					headers: { "WWW-Authenticate": challenge("invalid_token", "Invalid audience") }
				}, {
					category: "protected-resource",
					reason: "external_audience_mismatch"
				});
			}
			ctx.props = ext.props;
			ctx.auth = {
				token: accessToken,
				audience: configuredResource,
				scope: []
			};
		}
		if (!env.OAUTH_PROVIDER) env.OAUTH_PROVIDER = this.createOAuthHelpers(env);
		const apiHandler = apiRoute.handler;
		if (apiHandler.type === HandlerType.EXPORTED_HANDLER) return apiHandler.handler.fetch(request, env, ctx);
		else return new apiHandler.handler(ctx, env).fetch(request);
	}
	/**
	* Creates the helper methods object for OAuth operations
	* This is passed to the handler functions to allow them to interact with the OAuth system
	* @param env - Cloudflare Worker environment variables
	* @returns An instance of OAuthHelpers
	*/
	createOAuthHelpers(env) {
		return new OAuthHelpersImpl(env, this);
	}
	/**
	* Saves a grant to KV with appropriate TTL based on expiration
	* @param env - The environment bindings
	* @param grantKey - The KV key for the grant
	* @param grantData - The grant data to save
	* @param now - Current timestamp in seconds
	*/
	async saveGrantWithTTL(env, grantKey, grantData, now) {
		const minExpiration = now + KV_MIN_EXPIRATION_TTL_SECONDS + KV_EXPIRATION_CLAMP_MARGIN_SECONDS;
		const kvOptions = grantData.expiresAt !== void 0 ? { expiration: Math.max(grantData.expiresAt, minExpiration) } : {};
		try {
			await env.OAUTH_KV.put(grantKey, JSON.stringify(grantData), grantPutOptions(grantData, kvOptions));
		} catch (error) {
			this.throwRetryableTokenStorageErrorIfKvRateLimited(error);
			throw error;
		}
	}
	throwRetryableTokenStorageErrorIfKvRateLimited(error) {
		if (!this.isKvRateLimitError(error)) return;
		throw new OAuthError("temporarily_unavailable", {
			description: "Token issuance is temporarily unavailable; retry shortly",
			statusCode: 429,
			headers: { "Retry-After": "30" },
			internal: {
				category: "token-issuance",
				reason: "kv_rate_limited",
				detail: error
			}
		});
	}
	isKvRateLimitError(error) {
		if (!(error instanceof Error)) return false;
		return /KV .*failed: 429 Too Many Requests/i.test(error.message) || /429 Too Many Requests/i.test(error.message);
	}
	/**
	* Fetches client information from KV storage or via CIMD (Client ID Metadata Document)
	* This method is not private because `OAuthHelpers` needs to call it. Note that since
	* `OAuthProviderImpl` is not exposed outside this module, this is still effectively
	* module-private.
	*
	* Supports CIMD: If clientId is an HTTPS URL with a non-root path, the metadata
	* document will be fetched from that URL instead of looking up in KV storage.
	*
	* @param env - Cloudflare Worker environment variables
	* @param clientId - The client ID to look up (can be a regular ID or an HTTPS URL for CIMD)
	* @returns The client information, or null if the client does not exist. Null means
	* definitive absence; failures to determine the answer throw instead (KV errors
	* propagate, and a CIMD metadata fetch failure throws `CimdFetchError`), so an
	* upstream outage is distinguishable from an unregistered client.
	*/
	/**
	* Write a client record that is subject to `clientRegistrationTTL`. The record carries
	* the expiry it was written with, so a later token request can tell a registration the
	* provider may renew from a permanent one without listing KV. With the TTL unset the
	* record is written to last, and any stamp from an earlier configuration is dropped.
	*/
	async putRegisteredClient(env, client, now) {
		const ttl = this.options.clientRegistrationTTL;
		const { registrationExpiresAt: _previous, ...record } = client;
		if (ttl === void 0) {
			await env.OAUTH_KV.put(`client:${client.clientId}`, JSON.stringify(record));
			return;
		}
		await env.OAUTH_KV.put(`client:${client.clientId}`, JSON.stringify({
			...record,
			registrationExpiresAt: now + ttl
		}), { expirationTtl: ttl });
	}
	/**
	* Renew a dynamically registered client whose registration has passed half of
	* `clientRegistrationTTL`, so a client still exchanging tokens does not vanish from
	* under its live grants. Without this, a grant that outlives its registration fails
	* every refresh with `invalid_client` although nothing was revoked. Only records
	* stamped with `registrationExpiresAt` qualify: CIMD clients are never stored,
	* `createClient()` records never expire, and a record from before the stamp existed
	* cannot be told from a permanent one, so it keeps its original schedule and
	* re-registers once. The half-life rule bounds this to one write per client per half
	* TTL. Best effort: the token response it follows has already been produced.
	*
	* KV has no compare-and-set, so a `deleteClient()` that lands between the read below and
	* the write is undone by it, as it would be by a concurrent `updateClient()`. The window
	* is one KV round trip, once per client per half TTL; closing it needs the serialised
	* storage of #237.
	*/
	async renewClientRegistrationIfDue(env, client, now) {
		const ttl = this.options.clientRegistrationTTL;
		if (ttl === void 0 || client.registrationExpiresAt === void 0) return;
		if (client.registrationExpiresAt - now > ttl / 2) return;
		try {
			const current = await env.OAUTH_KV.get(`client:${client.clientId}`, { type: "json" });
			if (current) await this.putRegisteredClient(env, current, now);
		} catch (error) {
			console.warn(`Failed to renew client registration ${client.clientId}:`, error);
		}
	}
	async getClient(env, clientId) {
		if (isClientIdMetadataDocumentUrl(clientId)) {
			if (!this.options.clientIdMetadataDocumentEnabled) {
				const clientKey$1 = `client:${clientId}`;
				return env.OAUTH_KV.get(clientKey$1, { type: "json" });
			}
			if (!this.hasGlobalFetchStrictlyPublic()) throw new Error(`CIMD is enabled but 'global_fetch_strictly_public' compatibility flag is not set.`);
			try {
				return await fetchClientIdMetadataDocument(clientId, this.serverCapabilities, env.OAUTH_KV, this.options.clientIdMetadataDocumentFallback);
			} catch (error) {
				console.warn(`CIMD fetch failed for ${clientId}:`, error instanceof Error ? error.message : error);
				throw new CimdFetchError(clientId, error);
			}
		}
		const clientKey = `client:${clientId}`;
		return env.OAUTH_KV.get(clientKey, { type: "json" });
	}
	/** Resolve a value to the registry's canonical spelling, requiring one value. */
	/**
	* Resolve a stored grant or token resource. A 0.x record may hold an array; it resolves
	* when exactly one configured resource appears in it, so multi-audience grants for two
	* resources this server still hosts are ambiguous and fail closed.
	*/
	findStoredConfiguredResource(value) {
		if (!Array.isArray(value)) return this.findConfiguredResource(value);
		const matches = /* @__PURE__ */ new Set();
		for (const entry of value) {
			const configured = this.findConfiguredResource(entry);
			if (configured) matches.add(configured);
		}
		return matches.size === 1 ? [...matches][0] : void 0;
	}
	findConfiguredResource(value) {
		const distinct = Array.isArray(value) ? [...new Set(value)] : [value];
		const singular = distinct.length === 1 ? distinct[0] : void 0;
		if (typeof singular !== "string" || !validateResourceUri(singular)) return void 0;
		return this.resourceServers.map((server) => server.resourceMetadata.resource).find((configured) => isExactResource(singular, configured));
	}
	/**
	* Resolve a client-supplied RFC 8707 resource indicator to a configured resource.
	*
	* An exact match wins. Otherwise a request may name the URL it uses at the resource
	* when that URL differs from a configured resource only by query parameters the
	* configured resource does not constrain, such as `https://mcp.example.com/mcp?mode=x`
	* for `https://mcp.example.com/mcp`. The resource server already treats that URL as
	* covered by the resource (its 401 points at the resource's metadata, and the
	* resource's tokens are accepted there), and RFC 8707 §2.2 lets the authorization
	* server map a requested value to a more general resource. The audience stays the
	* configured resource, so the token is no broader. See {@link findCoveringResource}.
	* Only client requests use this; stored audiences and configuration stay exact.
	*/
	findRequestedResource(value) {
		const exact = this.findConfiguredResource(value);
		if (exact) return exact;
		const distinct = Array.isArray(value) ? [...new Set(value)] : [value];
		const singular = distinct.length === 1 ? distinct[0] : void 0;
		if (typeof singular !== "string" || !validateResourceUri(singular)) return void 0;
		return findCoveringResource(singular, this.resourceServers.map((server) => server.resourceMetadata.resource));
	}
	/** Select the audience for a new interactive authorization. */
	resolveAuthorizationRequestResource(requestedResource) {
		if (requestedResource === void 0) {
			const defaultResource = this.getDefaultAuthorizationResource();
			if (defaultResource) return defaultResource;
			throw new AuthorizationError("invalid_target", { description: "The resource parameter is required when the authorization server has multiple resources" });
		}
		const configured = this.findRequestedResource(requestedResource);
		if (!configured) throw new AuthorizationError("invalid_target", { description: "The resource parameter must name exactly one configured protected resource" });
		return configured;
	}
	/** Whether an existing grant belongs to the replacement bucket for a resource. */
	shouldReplaceGrantForResource(grantResource, resource) {
		if (grantResource === void 0) return this.getLegacyGrantResource() === resource;
		return isExactResource(grantResource, resource);
	}
	/** Select the audience for a new non-interactive grant such as EMA. */
	resolveNewTokenResource(requestedResource) {
		try {
			return this.resolveAuthorizationRequestResource(requestedResource);
		} catch (error) {
			if (error instanceof AuthorizationError) throw new OAuthError("invalid_target", {
				description: error.description,
				internal: {
					category: "resource-indicator",
					reason: "resource_invalid",
					detail: error
				}
			});
			throw error;
		}
	}
	/** Validate explicit resource syntax and configured-resource policy. */
	validateTokenRequestResourceIndicator(requestedResource) {
		if (requestedResource === void 0) return;
		if (!this.findRequestedResource(requestedResource)) throw new OAuthError("invalid_target", {
			description: "The resource parameter must name exactly one configured protected resource",
			internal: {
				category: "resource-indicator",
				reason: "resource_not_configured"
			}
		});
	}
	/** Resolve token exchange strictly within the subject token's audience ceiling. */
	resolveTokenExchangeResource(requestedResource, subjectResource) {
		const subjectAudience = this.findStoredConfiguredResource(this.resolveStoredTokenAudience(subjectResource));
		if (!subjectAudience) throw new OAuthError("invalid_target", {
			description: "Subject token is not bound to a configured resource",
			internal: {
				category: "resource-indicator",
				reason: "subject_token_audience_unbound"
			}
		});
		const resourceWasProvided = requestedResource !== void 0;
		const requestedAudience = resourceWasProvided ? this.findRequestedResource(requestedResource) : void 0;
		if (resourceWasProvided && (!requestedAudience || requestedAudience !== subjectAudience)) throw new OAuthError("invalid_target", {
			description: "The requested resource must exactly match the subject token audience",
			internal: {
				category: "resource-indicator",
				reason: "resource_subject_token_mismatch"
			}
		});
		return subjectAudience;
	}
	/**
	* Resolves an access-token audience from a token request and its authorization grant.
	* The configured canonical resource is inherited when omitted and cannot be overridden.
	*
	* The grant is checked before the request. A grant bound to a resource the server no longer
	* hosts fails with `invalid_grant` even when the request names that resource, as a client
	* repeating its grant's resource on refresh does: the grant is the defect, and `invalid_grant`
	* makes conformant clients discard their tokens and re-authorize, where `invalid_target`
	* would make them fail.
	*/
	resolveTokenResource(requestedResource, grant) {
		const grantedResource = grant.resource;
		const resourceWasProvided = requestedResource !== void 0;
		const canonicalRequestedResource = resourceWasProvided ? this.findRequestedResource(requestedResource) : void 0;
		const binding = this.resolveGrantBinding(grantedResource);
		if (resourceWasProvided && !canonicalRequestedResource) throw new OAuthError("invalid_target", {
			description: "The resource parameter must name exactly one configured protected resource",
			internal: {
				category: "resource-indicator",
				reason: "resource_not_configured"
			}
		});
		if (resourceWasProvided && canonicalRequestedResource !== binding.resource) throw binding.legacy ? new OAuthError("invalid_target", {
			description: "The requested resource does not match the server legacy-grant migration policy",
			internal: {
				category: "resource-indicator",
				reason: "legacy_grant_resource_mismatch"
			}
		}) : new OAuthError("invalid_target", {
			description: "The requested resource does not match the authorization grant",
			internal: {
				category: "resource-indicator",
				reason: "resource_grant_mismatch"
			}
		});
		return {
			audience: binding.resource,
			...grantedResource === binding.resource ? {} : { grantResourceBackfill: binding.resource }
		};
	}
	/**
	* The configured resource a stored grant belongs to: the one it is bound to, or for a grant
	* stored with no resource, the legacy-grant migration resource. Throws `invalid_grant` when
	* there is none, since only re-authorization can repair the grant.
	*/
	resolveGrantBinding(grantedResource) {
		if (grantedResource !== void 0) {
			const resource$1 = this.findStoredConfiguredResource(grantedResource);
			if (!resource$1) throw new OAuthError("invalid_grant", {
				description: "The authorization grant is bound to a resource this server no longer serves. Authorize again.",
				internal: {
					category: "resource-indicator",
					reason: "grant_audience_unbound"
				}
			});
			return {
				resource: resource$1,
				legacy: false
			};
		}
		const resource = this.getLegacyGrantResource();
		if (!resource) throw new OAuthError("invalid_grant", {
			description: "This legacy authorization grant has no resource binding and must be reauthorized",
			internal: {
				category: "resource-indicator",
				reason: "legacy_grant_unbound"
			}
		});
		return {
			resource,
			legacy: true
		};
	}
	/**
	* Creates and stores an access token
	* @param params - Options for creating the access token
	* @returns The access token string
	*/
	async createAccessToken(params) {
		const { userId, grantId, clientId, scope, encryptedProps, encryptionKey, expiresIn, audience, env } = params;
		if (!isValidAccessTokenTTL(expiresIn)) throw new OAuthError("invalid_request", {
			description: "Requested token lifetime must be at least 60 seconds",
			internal: {
				category: "token-issuance",
				reason: "requested_ttl_too_short"
			}
		});
		const accessToken = `${userId}:${grantId}:${generateRandomString(TOKEN_LENGTH)}`;
		const now = Math.floor(Date.now() / 1e3);
		const accessTokenId = await generateTokenId(accessToken);
		const accessTokenData = {
			id: accessTokenId,
			grantId,
			userId,
			createdAt: now,
			expiresAt: now + expiresIn,
			audience,
			scope,
			wrappedEncryptionKey: await wrapKeyWithToken(accessToken, encryptionKey),
			grant: {
				clientId,
				scope,
				encryptedProps
			}
		};
		try {
			await env.OAUTH_KV.put(`token:${userId}:${grantId}:${accessTokenId}`, JSON.stringify(accessTokenData), { expirationTtl: expiresIn });
		} catch (error) {
			this.throwRetryableTokenStorageErrorIfKvRateLimited(error);
			throw error;
		}
		return accessToken;
	}
	/**
	* Restricts requested scopes to the scopes available for the current flow.
	* If no scope is requested, all available scopes are returned.
	* @param requestedScope - The scope parameter from the request (string or array)
	* @param allowedScopes - The maximum scopes available for the current flow
	* @returns The requested scopes that are included in the allowed scopes
	*/
	/** Keep only scopes in `scopesSupported`, when the deployer configured one. */
	limitToSupportedScopes(scopes) {
		const supported = this.options.scopesSupported;
		return supported ? scopes.filter((scope) => supported.includes(scope)) : scopes;
	}
	downscope(requestedScope, allowedScopes) {
		if (!requestedScope) return allowedScopes;
		return (typeof requestedScope === "string" ? requestedScope.split(" ").filter(Boolean) : requestedScope).filter((scope) => allowedScopes.includes(scope));
	}
	/**
	* Checks if the global_fetch_strictly_public compatibility flag is enabled.
	* This flag is required for CIMD to prevent SSRF attacks.
	* See: https://developers.cloudflare.com/workers/configuration/compatibility-flags/#global-fetch-strictly-public
	*/
	hasGlobalFetchStrictlyPublic() {
		return !!(typeof Cloudflare !== "undefined" && Cloudflare.compatibilityFlags ? Cloudflare.compatibilityFlags : null)?.global_fetch_strictly_public;
	}
	/**
	* Builds a WWW-Authenticate header value with resource_metadata per RFC 9728 §5.1
	*/
	buildWwwAuthenticateHeader(resourceMetadataUrl, error, errorDescription, requiredScopes = [], resourceServer = this.resourceServers[0]) {
		let header = "Bearer realm=\"OAuth\"";
		if (resourceMetadataUrl) header += `, resource_metadata="${resourceMetadataUrl}"`;
		if (error) header += `, error="${error}"`;
		const challengeScopes = requiredScopes.length > 0 ? this.normalizeProtectedResourceScopes(requiredScopes) : this.getProtectedResourceScopes(resourceServer);
		if (challengeScopes.length > 0) header += `, scope="${challengeScopes.join(" ")}"`;
		if (errorDescription) header += `, error_description="${errorDescription}"`;
		return header;
	}
	/** Build the RFC 9728 well-known URL for the configured canonical resource. */
	getConfiguredResourceMetadataUrl(resource) {
		const authorityStart = resource.indexOf("://") + 3;
		const suffixOffset = resource.slice(authorityStart).search(/[/?]/);
		const suffixStart = suffixOffset === -1 ? resource.length : authorityStart + suffixOffset;
		let suffix = resource.slice(suffixStart);
		if (suffix === "/") suffix = "";
		if (suffix.startsWith("/?")) suffix = suffix.slice(1);
		return resource.slice(0, suffixStart) + PROTECTED_RESOURCE_WELL_KNOWN_PREFIX + suffix;
	}
	/**
	* RFC 9728 §3.3 requires metadata fetched from a challenge to identify the
	* original protected-resource URL. Descendant and alias routes can still use
	* a base audience, but must not advertise a document for a different URL.
	*/
	getResourceMetadataUrlForRequest(requestUrl, resourceServer) {
		const configuredResource = resourceServer.resourceMetadata.resource;
		if (isExactResource(requestUrl.href, configuredResource)) return this.getConfiguredResourceMetadataUrl(configuredResource);
		const resourceUrl = new URL(configuredResource);
		if (requestUrl.origin === resourceUrl.origin && requestCarriesResourceQuery(requestUrl, resourceUrl) && isPathDescendant(requestUrl.pathname, resourceUrl.pathname)) return this.getConfiguredResourceMetadataUrl(configuredResource);
	}
	/**
	* Helper function to create OAuth error responses.
	*
	* `internal` (optional) carries a tagged, server-side-only reason. It is
	* forwarded to the deployer's `onError` hook but never placed on the wire,
	* so the public response stays RFC-compliant and free of information leak
	* while the deployer can still observe which check failed.
	*/
	createErrorResponse(code, options, internal, request) {
		const { description } = options;
		const responseStatus = options.statusCode ?? 400;
		const responseHeaders = {
			...NO_CACHE_HEADERS,
			...options.headers ?? {}
		};
		const customErrorResponse = this.options.onError?.({
			code,
			description,
			status: responseStatus,
			headers: responseHeaders,
			internal,
			...request ? { request } : {}
		});
		const body = JSON.stringify({
			error: code,
			error_description: description
		});
		const response = customErrorResponse ?? new Response(body, {
			status: responseStatus,
			headers: {
				"Content-Type": "application/json",
				...responseHeaders
			}
		});
		this.errorResponses.add(response);
		return response;
	}
};
/**
* Intentional public error from an external bearer-token validator.
*
* Throw only from `resolveExternalToken` when an expected validation outcome
* should become a structured protected-resource response. Ordinary errors and
* {@link OAuthError} retain their pre-existing behavior and propagate as
* unexpected failures.
*/
var ExternalTokenError = class extends Error {
	/**
	* Creates an intentional external-token validation error.
	* @param code - Standard OAuth error code to return
	* @param options - Public response details
	*/
	constructor(code, options) {
		super(options.description);
		this.name = "ExternalTokenError";
		this.code = code;
		this.description = options.description;
		this.statusCode = options.statusCode;
		this.headers = options.headers;
		this.requiredScopes = options.requiredScopes;
	}
};
/**
* Thrown when fetching a Client ID Metadata Document (CIMD) fails — the
* server-to-server fetch errored, timed out, or returned an invalid document.
* Distinct from a client that simply does not exist, which is reported as a
* null client lookup result.
*
* At the token endpoint the provider handles this itself: the wire response
* stays a generic `invalid_client` / "Client not found", and the failure is
* reported through the `onError` hook's `internal` field (category
* `client-id-metadata-document`) together with the originating `request`.
*
* `OAuthHelpers` methods that look up clients (`lookupClient`, and methods
* built on it such as `exchangeToken`) let this error propagate to the
* caller. Callers that previously relied on a `null` result for these
* failures should catch it to preserve their error contract.
*/
var CimdFetchError = class extends Error {
	/**
	* Creates an error for a failed CIMD fetch or validation.
	* @param metadataUrl - The CIMD URL that could not be resolved
	* @param cause - The underlying fetch or validation failure
	*/
	constructor(metadataUrl, cause) {
		const detail = cause instanceof Error ? cause.message : String(cause);
		super(`CIMD fetch failed for ${metadataUrl}: ${detail}`);
		this.reason = "metadata_resolution_failed";
		this.name = "CimdFetchError";
		this.metadataUrl = metadataUrl;
		this.detail = detail;
	}
};
/**
* Default expiration time for access tokens (1 hour in seconds)
*/
const DEFAULT_ACCESS_TOKEN_TTL = 3600;
/**
* Default expiration time for refresh tokens (30 days in seconds)
*/
const DEFAULT_REFRESH_TOKEN_TTL = 720 * 60 * 60;
/**
* Default expiration time for dynamically registered clients (90 days in seconds)
*/
const DEFAULT_CLIENT_REGISTRATION_TTL = 2160 * 60 * 60;
/**
* Minimum number of seconds an absolute KV expiration must be in the future.
* Cloudflare KV rejects `put` calls whose `expiration` is less than 60 seconds
* away with "400 Invalid expiration ... Expiration times must be at least 60
* seconds in the future." We use this to treat near-expiry grants as expired and
* to clamp absolute expirations when writing grants back to KV.
*/
const KV_MIN_EXPIRATION_TTL_SECONDS = 60;
/** Whether a registration refused without `none` on offer would otherwise have been a public client. */
function wouldRegisterPublicClient(clientMetadata, server) {
	if (!clientMetadata) return false;
	try {
		return resolveDynamicClientRegistrationMetadata(clientMetadata, server).tokenEndpointAuthMethod === "none";
	} catch {
		return false;
	}
}
/** The combined provider's resource metadata with its required scopes resolved into `scopes_supported`. */
function withRequiredScopes(metadata, requiredScopes) {
	if (!metadata || typeof metadata !== "object") return metadata;
	const { scopes_supported: deprecated, ...rest } = metadata;
	const scopes = resolveRequiredScopes(requiredScopes, deprecated);
	return scopes === void 0 ? rest : {
		...rest,
		scopes_supported: scopes
	};
}
/** A refresh-token lifetime: 0 for "issue no refresh token", else a lifetime KV can store. */
function isValidRefreshTokenTTL(ttl) {
	return ttl === 0 || isValidAccessTokenTTL(ttl);
}
/**
* Reads a `purgeExpiredData` cursor: the phase to resume and KV's opaque cursor within it
* (empty for the start of that phase). No cursor starts a new sweep with the grants.
*/
function parsePurgeCursor(cursor) {
	if (cursor === void 0) return { phase: "grants" };
	const separator = cursor.indexOf(":");
	const phase = cursor.slice(0, separator);
	if (separator < 0 || phase !== "grants" && phase !== "tokens") throw new TypeError("Invalid purgeExpiredData cursor");
	const kvCursor = cursor.slice(separator + 1);
	return kvCursor ? {
		phase,
		kvCursor
	} : { phase };
}
/**
* RFC 6749 §6: a token request may narrow the grant's scopes. One that names scopes but none the
* grant holds would otherwise get a token with no scope at all; it is `invalid_scope` instead.
*/
function grantsNoneOfTheRequestedScopes(requested, granted) {
	return (typeof requested === "string" ? requested.split(" ").filter(Boolean) : requested ?? []).length > 0 && granted.length === 0;
}
/** Reads a request body as text, or returns undefined once it passes `maxBytes`. */
async function readTextWithLimit(request, maxBytes) {
	const reader = request.body?.getReader();
	if (!reader) return "";
	const chunks = [];
	let total = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.byteLength;
		if (total > maxBytes) {
			reader.cancel().catch(() => void 0);
			return;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return new TextDecoder().decode(bytes);
}
function isValidAccessTokenTTL(value) {
	return Number.isInteger(value) && value >= KV_MIN_EXPIRATION_TTL_SECONDS;
}
/**
* Safety margin (seconds) added on top of `KV_MIN_EXPIRATION_TTL_SECONDS` when clamping an
* absolute KV expiration. Absolute expirations are validated against KV's clock at the
* moment the write is processed, so writing exactly `now + 60` can be rejected once
* worker→KV latency or minor clock skew is accounted for. The margin keeps clamped writes
* comfortably above KV's hard minimum without meaningfully extending a grant's lifetime.
*/
const KV_EXPIRATION_CLAMP_MARGIN_SECONDS = 5;
/**
* Default batch size for purgeExpiredData. Conservative to stay within
* Cloudflare's 1000 subrequest limit per invocation.
*/
const DEFAULT_PURGE_BATCH_SIZE = 50;
/**
* Maximum supported Cloudflare KV list page size.
*/
const MAX_KV_LIST_LIMIT = 1e3;
/**
* How many grants written without key metadata `completeAuthorization()` reads at
* once while looking for grants to replace. Grants written with key metadata are
* matched from `list()` alone and never read.
*/
const DEFAULT_REVOKE_EXISTING_GRANTS_BATCH_SIZE = 50;
/** KV serialises key metadata as JSON and rejects a write carrying more than this. */
const MAX_KV_METADATA_BYTES = 1024;
/**
* Key metadata for a grant record, or `undefined` when it would not fit. A grant
* written without metadata is read individually when scanned, exactly like a grant
* written before metadata existed; that only happens when a `client_id` and its
* resources together exceed a kilobyte.
*/
function grantKeyMetadata(grant) {
	const metadata = { clientId: grant.clientId };
	if (grant.resource !== void 0) metadata.resource = grant.resource;
	return new TextEncoder().encode(JSON.stringify(metadata)).byteLength <= MAX_KV_METADATA_BYTES ? metadata : void 0;
}
/** Every grant write goes through here so the key metadata cannot drift from the record. */
function grantPutOptions(grant, expiry = {}) {
	const metadata = grantKeyMetadata(grant);
	return metadata ? {
		...expiry,
		metadata
	} : expiry;
}
/** Splits `grant:{userId}:{grantId}`. Grant IDs never contain `:`, so the last one separates them. */
function parseGrantKey(name) {
	const rest = name.slice(6);
	const separator = rest.lastIndexOf(":");
	if (!name.startsWith("grant:") || separator <= 0 || separator === rest.length - 1) return void 0;
	return {
		userId: rest.slice(0, separator),
		grantId: rest.slice(separator + 1)
	};
}
/** Whether a listed key carries metadata this version can match a grant on. */
function isGrantKeyMetadata(value) {
	if (typeof value !== "object" || value === null) return false;
	const { clientId, resource } = value;
	return typeof clientId === "string" && (resource === void 0 || typeof resource === "string" || Array.isArray(resource));
}
/**
* Length of generated token strings
*/
const TOKEN_LENGTH = 32;
const ISSUED_GRANT_ID_PATTERN = /^[A-Za-z0-9_-]{16}$/;
const ISSUED_TOKEN_SECRET_PATTERN = /* @__PURE__ */ new RegExp(`^[A-Za-z0-9_-]{${TOKEN_LENGTH}}$`);
/**
* Checks if a resource server matches an audience claim.
* Uses origin comparison (case-insensitive hostname via URL normalization)
* and path-prefix matching on path boundaries for RFC 8707 resource indicators.
* @param resourceServerUrl - The resource server URL (from request)
* @param audienceValue - The audience value from token
* @returns true if they match, false otherwise
*/
function audienceMatches(resourceServerUrl, audienceValue) {
	try {
		const resource = new URL(resourceServerUrl);
		const audience = new URL(audienceValue);
		if (resource.origin !== audience.origin) return false;
		if (!requestCarriesResourceQuery(resource, audience)) return false;
		if (audience.pathname === "/" || audience.pathname === "") return true;
		const descendantPrefix = audience.pathname.endsWith("/") ? audience.pathname : audience.pathname + "/";
		return resource.pathname === audience.pathname || resource.pathname.startsWith(descendantPrefix);
	} catch {
		return false;
	}
}
/** Whether a request or audience names one canonical configured resource. */
function isExactResource(value, configuredResource) {
	if (Array.isArray(value)) return value.some((entry) => typeof entry === "string" && resourceMatches(entry, configuredResource));
	return typeof value === "string" && resourceMatches(value, configuredResource);
}
/** RFC 9110 §9.3.2: a HEAD response carries the GET headers and no body. */
function withoutBodyForHead(request, response) {
	if (request.method !== "HEAD") return response;
	return new Response(null, {
		status: response.status,
		headers: response.headers
	});
}
/** Whether `candidate` is `base` or a path-boundary descendant of it (trailing slashes ignored). */
function isPathDescendant(candidate, base) {
	if (base === "" || base === "/") return true;
	if (base.endsWith("/")) return candidate.startsWith(base);
	return candidate === base || candidate.startsWith(`${base}/`);
}
/**
* Hashes a secret value using SHA-256
* @param secret - The secret value to hash
* @returns A hex string representation of the hash
*/
async function hashSecret(secret) {
	return generateTokenId(secret);
}
/**
* Parses RFC 6749 HTTP Basic client credentials.
*/
function parseBasicAuthorizationHeader(header) {
	if (!header) return { kind: "not-basic" };
	const schemeEnd = header.search(/[ \t]/);
	if ((schemeEnd === -1 ? header : header.slice(0, schemeEnd)).toLowerCase() !== "basic") return { kind: "not-basic" };
	if (schemeEnd === -1) return { kind: "malformed" };
	const encodedCredentials = header.slice(schemeEnd).trim();
	if (!encodedCredentials || /[ \t]/.test(encodedCredentials)) return { kind: "malformed" };
	try {
		const credentials = atob(encodedCredentials);
		const separatorIndex = credentials.indexOf(":");
		if (separatorIndex === -1) return { kind: "malformed" };
		return {
			kind: "credentials",
			clientId: decodeFormUrlEncodedComponent(credentials.slice(0, separatorIndex)),
			clientSecret: decodeFormUrlEncodedComponent(credentials.slice(separatorIndex + 1))
		};
	} catch {
		return { kind: "malformed" };
	}
}
/**
* Decodes an application/x-www-form-urlencoded component.
* @param value - The encoded component value
* @returns The decoded component value
*/
function decodeFormUrlEncodedComponent(value) {
	return decodeURIComponent(value.replace(/\+/g, " "));
}
/**
* Whether a bearer credential has the exact shape of a token this provider issues:
* `{userId}:{grantId}:{secret}`, with a 16-character grant ID and a TOKEN_LENGTH secret from
* generateRandomString's alphabet. Parsed from the right, because a deployer's user ID may itself
* contain `:`. An external credential with exactly this shape would be treated as ours; opaque API
* keys, PATs and JWTs don't have it.
*/
function isIssuedTokenFormat(token) {
	const parts = token.split(":");
	if (parts.length < 3) return false;
	const secret = parts[parts.length - 1];
	const grantId = parts[parts.length - 2];
	return parts.slice(0, -2).join(":").length > 0 && ISSUED_GRANT_ID_PATTERN.test(grantId) && ISSUED_TOKEN_SECRET_PATTERN.test(secret);
}
/**
* Generates a cryptographically secure random string
* @param length - The length of the string to generate
* @returns A random string of the specified length
*/
function generateRandomString(length) {
	const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
	let result = "";
	const values = new Uint8Array(length);
	crypto.getRandomValues(values);
	for (let i = 0; i < length; i++) result += characters.charAt(values[i] % 64);
	return result;
}
/**
* Generates a token ID by hashing the token value using SHA-256
* @param token - The token to hash
* @returns A hex string representation of the hash
*/
async function generateTokenId(token) {
	const data = new TextEncoder().encode(token);
	const hashBuffer = await crypto.subtle.digest("SHA-256", data);
	return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
/**
* Checks if a URI is a loopback redirect URI (127.0.0.0/8, ::1, or localhost).
* Per RFC 8252 Section 7.3, loopback IPs get special port handling. This library
* applies the same port flexibility to localhost for native apps (e.g., Claude Code).
*/
function isLoopbackUri(uri) {
	try {
		return isLoopbackHostname(new URL(uri).hostname);
	} catch {
		return false;
	}
}
/**
* Validates a redirect URI against registered URIs with RFC 8252 loopback support.
* For loopback URIs (127.x.x.x, ::1, localhost), any port is allowed as long as scheme, host, path, and query match.
* For non-loopback URIs, exact match is required.
*/
function isValidRedirectUri(requestUri, registeredUris) {
	return registeredUris.some((registered) => {
		if (isLoopbackUri(requestUri) && isLoopbackUri(registered)) try {
			const reqUrl = new URL(requestUri);
			const regUrl = new URL(registered);
			return reqUrl.protocol === regUrl.protocol && reqUrl.hostname === regUrl.hostname && reqUrl.pathname === regUrl.pathname && reqUrl.search === regUrl.search;
		} catch {
			return false;
		}
		return requestUri === registered;
	});
}
/**
* Encodes a string as base64url (URL-safe base64)
* @param str - The string to encode
* @returns The base64url encoded string
*/
function base64UrlEncode(str) {
	return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
/**
* Encodes an ArrayBuffer as base64 string
* @param buffer - The ArrayBuffer to encode
* @returns The base64 encoded string
*/
function arrayBufferToBase64(buffer) {
	return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}
/**
* Decodes a base64 string to an ArrayBuffer
* @param base64 - The base64 string to decode
* @returns The decoded ArrayBuffer
*/
function base64ToArrayBuffer(base64) {
	const binaryString = atob(base64);
	const bytes = new Uint8Array(binaryString.length);
	for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
	return bytes.buffer;
}
/**
* Encrypts props data with a newly generated key
* @param data - The data to encrypt
* @returns An object containing the encrypted data and the generated key
*/
async function encryptProps(data) {
	const key = await crypto.subtle.generateKey({
		name: "AES-GCM",
		length: 256
	}, true, ["encrypt", "decrypt"]);
	const iv = new Uint8Array(12);
	const jsonData = JSON.stringify(data);
	const encodedData = new TextEncoder().encode(jsonData);
	return {
		encryptedData: arrayBufferToBase64(await crypto.subtle.encrypt({
			name: "AES-GCM",
			iv
		}, key, encodedData)),
		key
	};
}
/**
* Decrypts encrypted props data using the provided key
* @param key - The CryptoKey to use for decryption
* @param encryptedData - The encrypted data as a base64 string
* @returns The decrypted data object
*/
async function decryptProps(key, encryptedData) {
	const encryptedBuffer = base64ToArrayBuffer(encryptedData);
	const iv = new Uint8Array(12);
	const decryptedBuffer = await crypto.subtle.decrypt({
		name: "AES-GCM",
		iv
	}, key, encryptedBuffer);
	const jsonData = new TextDecoder().decode(decryptedBuffer);
	return JSON.parse(jsonData);
}
const WRAPPING_KEY_HMAC_KEY = new Uint8Array([
	34,
	126,
	38,
	134,
	141,
	241,
	225,
	109,
	128,
	112,
	234,
	23,
	151,
	91,
	71,
	166,
	130,
	24,
	250,
	135,
	40,
	174,
	222,
	133,
	181,
	29,
	74,
	217,
	150,
	202,
	202,
	67
]);
/**
* Derives a wrapping key from a token string
* This intentionally uses a different method than token ID generation
* to ensure the token ID cannot be used to derive the wrapping key
* @param tokenStr - The token string to use as key material
* @returns A Promise resolving to the derived CryptoKey
*/
async function deriveKeyFromToken(tokenStr) {
	const encoder = new TextEncoder();
	const hmacKey$1 = await crypto.subtle.importKey("raw", WRAPPING_KEY_HMAC_KEY, {
		name: "HMAC",
		hash: "SHA-256"
	}, false, ["sign"]);
	const hmacResult = await crypto.subtle.sign("HMAC", hmacKey$1, encoder.encode(tokenStr));
	return await crypto.subtle.importKey("raw", hmacResult, { name: "AES-KW" }, false, ["wrapKey", "unwrapKey"]);
}
/**
* Wraps an encryption key using a token-derived key
* @param tokenStr - The token string to use for key wrapping
* @param keyToWrap - The encryption key to wrap
* @returns A Promise resolving to the wrapped key as a base64 string
*/
async function wrapKeyWithToken(tokenStr, keyToWrap) {
	const wrappingKey = await deriveKeyFromToken(tokenStr);
	return arrayBufferToBase64(await crypto.subtle.wrapKey("raw", keyToWrap, wrappingKey, { name: "AES-KW" }));
}
/**
* Unwraps an encryption key using a token-derived key
* @param tokenStr - The token string used for key wrapping
* @param wrappedKeyBase64 - The wrapped key as a base64 string
* @returns A Promise resolving to the unwrapped CryptoKey
*/
async function unwrapKeyWithToken(tokenStr, wrappedKeyBase64) {
	const wrappingKey = await deriveKeyFromToken(tokenStr);
	const wrappedKeyBuffer = base64ToArrayBuffer(wrappedKeyBase64);
	return await crypto.subtle.unwrapKey("raw", wrappedKeyBuffer, wrappingKey, { name: "AES-KW" }, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}
/**
* Class that implements the OAuth helper methods
* Provides methods for OAuth operations needed by handlers
*/
var OAuthHelpersImpl = class {
	/**
	* Creates a new OAuthHelpers instance
	* @param env - Cloudflare Worker environment variables
	* @param provider - Reference to the parent provider instance
	*/
	constructor(env, provider) {
		this.env = env;
		this.provider = provider;
	}
	/**
	* Parses an OAuth authorization request from the HTTP request
	* @param request - The HTTP request containing OAuth parameters
	* @returns The parsed authorization request parameters
	* @throws AuthorizationError for expected authorization-request validation failures
	* @throws CimdFetchError when the client ID is a CIMD URL whose document cannot be resolved
	*/
	async parseAuthRequest(request) {
		const url = new URL(request.url);
		if (this.provider.hasExplicitIssuer && !this.provider.isAuthorizationEndpointRequest(url)) throw new AuthorizationError("invalid_request", { description: "Authorization request was sent to an unconfigured endpoint" });
		const responseType = url.searchParams.get("response_type") || "";
		const clientId = url.searchParams.get("client_id") || "";
		const redirectUri = url.searchParams.get("redirect_uri") || "";
		const scope = (url.searchParams.get("scope") || "").split(" ").filter(Boolean);
		const state = url.searchParams.get("state") || "";
		const codeChallenge = url.searchParams.get("code_challenge") || void 0;
		const codeChallengeMethod = url.searchParams.get("code_challenge_method") || void 0;
		const issuer = this.provider.getAuthorizationServerIssuer(url);
		const resourceParams = url.searchParams.getAll("resource");
		const resourceParam = resourceParams.length > 0 ? resourceParams.length === 1 ? resourceParams[0] : resourceParams : void 0;
		if (!clientId) throw new AuthorizationError("invalid_request", { description: "client_id is required" });
		const clientInfo = await this.lookupClient(clientId);
		if (!clientInfo) throw new AuthorizationError("invalid_request", { description: "Invalid client_id" });
		try {
			validateRedirectUri(redirectUri, this.provider.serverCapabilities);
		} catch {
			throw new AuthorizationError("invalid_request", { description: "Invalid redirect URI" });
		}
		if (!redirectUri || !isValidRedirectUri(redirectUri, clientInfo.redirectUris)) throw new AuthorizationError("invalid_request", { description: "Invalid redirect URI" });
		const withRedirect = (error) => {
			throw withAuthorizationRedirect(error, redirectUri, state || void 0, issuer);
		};
		let resource;
		try {
			resource = this.provider.resolveAuthorizationRequestResource(resourceParam);
		} catch (error) {
			if (error instanceof AuthorizationError) withRedirect(error);
			throw error;
		}
		try {
			validateAuthorizationResponseType(this.provider.serverCapabilities, responseType, clientInfo.responseTypes);
			validateAuthorizationPkce(this.provider.serverCapabilities, {
				responseType,
				codeChallenge,
				codeChallengeMethod
			}, clientInfo);
		} catch (error) {
			if (error instanceof AuthorizationError) withRedirect(error);
			throw error;
		}
		return {
			responseType,
			clientId,
			redirectUri,
			scope,
			state,
			codeChallenge,
			codeChallengeMethod,
			resource,
			issuer
		};
	}
	/**
	* Looks up a client by its client ID
	* @param clientId - The client ID to look up
	* @returns A Promise resolving to the client info, or null if the client does not
	* exist. Null means definitive absence; failures to determine the answer throw
	* instead (KV errors propagate, and a CIMD metadata fetch failure throws
	* `CimdFetchError`), so an upstream outage cannot masquerade as an unregistered
	* client.
	* @throws CimdFetchError when the client ID is a CIMD URL and fetching or
	* validating the metadata document fails.
	*/
	async lookupClient(clientId) {
		const client = await this.provider.getClient(this.env, clientId);
		return client ? toPublicClientInfo(client) : null;
	}
	/**
	* Completes an authorization request by creating a grant and an authorization code.
	* @param options - Options specifying the grant details
	* @returns A Promise resolving to an object containing the redirect URL
	* @throws Error when the request's response type is not permitted
	* @throws CimdFetchError when the client ID is a CIMD URL whose document cannot be resolved
	*/
	async completeAuthorization(options) {
		const { clientId, redirectUri } = options.request;
		if (!clientId || !redirectUri) throw new Error("Client ID and Redirect URI are required in the authorization request.");
		if (typeof options.userId !== "string" || options.userId.length === 0 || options.userId.includes(":")) throw new TypeError("userId must be a non-empty string without \":\"");
		const clientInfo = await this.lookupClient(clientId);
		if (!clientInfo || !isValidRedirectUri(redirectUri, clientInfo.redirectUris)) throw new Error("Invalid redirect URI. The redirect URI provided does not match any registered URI for this client.");
		try {
			validateRedirectUri(redirectUri, this.provider.serverCapabilities);
		} catch {
			throw new AuthorizationError("invalid_request", { description: "Invalid redirect URI" });
		}
		validateAuthorizationResponseType(this.provider.serverCapabilities, options.request.responseType, clientInfo.responseTypes);
		const effectiveResource = this.provider.resolveAuthorizationRequestResource(options.request.resource);
		validateAuthorizationPkce(this.provider.serverCapabilities, options.request, clientInfo);
		let grantsToRevoke = [];
		const isCimdClient = !!this.provider.options.clientIdMetadataDocumentEnabled && isClientIdMetadataDocumentUrl(clientId);
		if (options.revokeExistingGrants ?? !isCimdClient) {
			const readConcurrency = DEFAULT_REVOKE_EXISTING_GRANTS_BATCH_SIZE;
			grantsToRevoke = await this.findGrantIds(options.userId, (grant$1) => grant$1.clientId === clientId && this.provider.shouldReplaceGrantForResource(grant$1.resource, effectiveResource), readConcurrency);
		}
		const grantId = generateRandomString(16);
		const { encryptedData, key: encryptionKey } = await encryptProps(options.props);
		const now = Math.floor(Date.now() / 1e3);
		const authCodeSecret = generateRandomString(32);
		const authCode = `${options.userId}:${grantId}:${authCodeSecret}`;
		const authCodeId = await hashSecret(authCode);
		const authCodeWrappedKey = await wrapKeyWithToken(authCode, encryptionKey);
		const grant = {
			id: grantId,
			clientId: options.request.clientId,
			userId: options.userId,
			scope: options.scope,
			metadata: options.metadata,
			encryptedProps: encryptedData,
			createdAt: now,
			authCodeId,
			authCodeWrappedKey,
			codeChallenge: options.request.codeChallenge,
			codeChallengeMethod: options.request.codeChallengeMethod,
			resource: effectiveResource,
			redirectUri: options.request.redirectUri
		};
		const grantKey = `grant:${options.userId}:${grantId}`;
		await this.env.OAUTH_KV.put(grantKey, JSON.stringify(grant), grantPutOptions(grant, { expirationTtl: 600 }));
		const redirectUrl = new URL(options.request.redirectUri);
		redirectUrl.searchParams.set("code", authCode);
		if (options.request.state) redirectUrl.searchParams.set("state", options.request.state);
		if (options.request.issuer) redirectUrl.searchParams.set("iss", options.request.issuer);
		try {
			await Promise.allSettled(grantsToRevoke.map((oldGrantId) => this.revokeGrant(oldGrantId, options.userId)));
		} catch {}
		return { redirectTo: redirectUrl.toString() };
	}
	/**
	* IDs of the user's grants that satisfy `matches`, judged from KV key metadata
	* wherever a grant carries it. Only grants written without metadata, by a version
	* before 1.0 or because theirs would not fit, are read, `readConcurrency` at a time.
	*
	* This runs on the interactive authorization path, where the pre-metadata cost of one
	* `get()` per grant broke re-authorization for a user with more grants than a Worker
	* has subrequests. The cost is now one `list()` per thousand grants plus one `get()`
	* per legacy grant, and every refresh rewrites its grant with metadata, so the legacy
	* share shrinks on its own.
	*/
	async findGrantIds(userId, matches, readConcurrency) {
		const grantIds = [];
		for await (const grants of this.findGrants(userId, matches, readConcurrency)) grantIds.push(...grants.map((grant) => grant.grantId));
		return grantIds;
	}
	/**
	* Finds grants matching `matches`, for one user or, with `userId` undefined, for every user.
	* Metadata-carrying keys are matched without a read; legacy grants are read,
	* `readConcurrency` at a time. Matches are yielded as they are found (each page's metadata
	* matches, then each batch of reads), so a caller can act on them before the scan goes on.
	*/
	async *findGrants(userId, matches, readConcurrency) {
		const prefix = userId === void 0 ? "grant:" : `grant:${userId}:`;
		let cursor;
		do {
			const page = await this.env.OAUTH_KV.list({
				prefix,
				limit: MAX_KV_LIST_LIMIT,
				cursor
			});
			const toRead = [];
			const found = [];
			for (const key of page.keys) {
				const owner = parseGrantKey(key.name);
				if (!owner || userId !== void 0 && owner.userId !== userId) continue;
				if (isGrantKeyMetadata(key.metadata)) {
					if (matches(key.metadata)) found.push(owner);
				} else toRead.push({
					name: key.name,
					...owner
				});
			}
			if (found.length > 0) yield found;
			for (let start = 0; start < toRead.length; start += readConcurrency) {
				const batch = toRead.slice(start, start + readConcurrency);
				const grants = await Promise.all(batch.map(({ name }) => this.env.OAUTH_KV.get(name, { type: "json" })));
				const read = batch.filter((_, index) => {
					const grant = grants[index];
					return grant !== null && matches(grant);
				});
				if (read.length > 0) yield read.map(({ userId: userId$1, grantId }) => ({
					userId: userId$1,
					grantId
				}));
			}
			cursor = page.list_complete ? void 0 : page.cursor;
		} while (cursor);
	}
	/**
	* Creates a new OAuth client
	* @param clientInfo - Partial client information to create the client with
	* @returns A Promise resolving to the created client info
	*/
	async createClient(clientInfo) {
		const clientId = generateRandomString(16);
		const authMethodWasExplicit = clientInfo.tokenEndpointAuthMethod !== void 0;
		const tokenEndpointAuthMethod = clientInfo.tokenEndpointAuthMethod || "client_secret_basic";
		const isPublicClient = tokenEndpointAuthMethod === "none";
		const newClient = {
			clientId,
			redirectUris: clientInfo.redirectUris || [],
			clientName: clientInfo.clientName,
			logoUri: clientInfo.logoUri,
			clientUri: clientInfo.clientUri,
			policyUri: clientInfo.policyUri,
			tosUri: clientInfo.tosUri,
			jwksUri: clientInfo.jwksUri,
			i18n: clientInfo.i18n,
			contacts: clientInfo.contacts,
			grantTypes: clientInfo.grantTypes || [
				GrantType.AUTHORIZATION_CODE,
				GrantType.REFRESH_TOKEN,
				...this.provider.options.allowTokenExchangeGrant ? [GrantType.TOKEN_EXCHANGE] : []
			],
			responseTypes: clientInfo.responseTypes || ["code"],
			registrationDate: Math.floor(Date.now() / 1e3),
			tokenEndpointAuthMethod,
			...authMethodWasExplicit ? { authMethodExplicit: true } : {}
		};
		validateRegisteredRedirectUris(newClient.redirectUris, this.provider.serverCapabilities);
		validateClientCapabilities(this.provider.serverCapabilities, {
			grantTypes: newClient.grantTypes,
			responseTypes: newClient.responseTypes,
			tokenEndpointAuthMethod
		});
		let clientSecret;
		if (!isPublicClient) {
			clientSecret = generateRandomString(32);
			newClient.clientSecret = await hashSecret(clientSecret);
		}
		await this.env.OAUTH_KV.put(`client:${clientId}`, JSON.stringify(newClient));
		const clientResponse = toPublicClientInfo(newClient);
		if (!isPublicClient && clientSecret) clientResponse.clientSecret = clientSecret;
		return clientResponse;
	}
	/**
	* Lists all registered OAuth clients with pagination support
	* @param options - Optional pagination parameters (limit and cursor)
	* @returns A Promise resolving to the list result with items and optional cursor
	*/
	async listClients(options) {
		const listOptions = { prefix: "client:" };
		if (options?.limit !== void 0) listOptions.limit = options.limit;
		if (options?.cursor !== void 0) listOptions.cursor = options.cursor;
		const response = await this.env.OAUTH_KV.list(listOptions);
		const clients = [];
		const promises = response.keys.map(async (key) => {
			const clientId = key.name.substring(7);
			const client = await this.provider.getClient(this.env, clientId);
			if (client) clients.push(toPublicClientInfo(client));
		});
		await Promise.all(promises);
		return {
			items: clients,
			cursor: response.list_complete ? void 0 : response.cursor
		};
	}
	/**
	* Updates an existing OAuth client
	* @param clientId - The ID of the client to update
	* @param updates - Partial client information with fields to update
	* @returns A Promise resolving to the updated client info, or null if not found
	*/
	async updateClient(clientId, updates) {
		if (this.provider.options.clientIdMetadataDocumentEnabled && isClientIdMetadataDocumentUrl(clientId)) throw new TypeError("Client ID Metadata Document clients are updated by changing their document");
		const client = await this.provider.getClient(this.env, clientId);
		if (!client) return null;
		if (updates.redirectUris !== void 0) {
			if (!Array.isArray(updates.redirectUris) || updates.redirectUris.length === 0) throw new Error("redirectUris must not be empty");
			validateRegisteredRedirectUris(updates.redirectUris, this.provider.serverCapabilities);
		}
		const authMethodWasExplicit = updates.tokenEndpointAuthMethod !== void 0;
		const authMethod = updates.tokenEndpointAuthMethod || client.tokenEndpointAuthMethod || "client_secret_basic";
		const isPublicClient = authMethod === "none";
		let secretToStore = client.clientSecret;
		let originalSecret = void 0;
		if (isPublicClient) secretToStore = void 0;
		else if (updates.clientSecret) {
			originalSecret = updates.clientSecret;
			secretToStore = await hashSecret(updates.clientSecret);
		}
		const updatedClient = {
			...client,
			...updates,
			clientId: client.clientId,
			tokenEndpointAuthMethod: authMethod,
			authMethodExplicit: authMethodWasExplicit ? true : client.authMethodExplicit
		};
		if (updates.grantTypes !== void 0 || updates.responseTypes !== void 0 || updates.tokenEndpointAuthMethod !== void 0) validateClientCapabilities(this.provider.serverCapabilities, {
			grantTypes: updatedClient.grantTypes ?? [GrantType.AUTHORIZATION_CODE, GrantType.REFRESH_TOKEN],
			responseTypes: updatedClient.responseTypes ?? ["code"],
			tokenEndpointAuthMethod: authMethod
		});
		if (!isPublicClient && secretToStore) updatedClient.clientSecret = secretToStore;
		else delete updatedClient.clientSecret;
		if (client.registrationExpiresAt === void 0) await this.env.OAUTH_KV.put(`client:${updatedClient.clientId}`, JSON.stringify(updatedClient));
		else await this.provider.putRegisteredClient(this.env, updatedClient, Math.floor(Date.now() / 1e3));
		const response = toPublicClientInfo(updatedClient);
		if (!isPublicClient && originalSecret) response.clientSecret = originalSecret;
		return response;
	}
	/**
	* Deletes an OAuth client and revokes all associated grants across all users.
	* @param clientId - The ID of the client to delete
	* @returns A Promise resolving when the deletion is confirmed.
	*/
	async deleteClient(clientId) {
		await this.env.OAUTH_KV.delete(`client:${clientId}`);
		const grants = this.findGrants(void 0, (grant) => grant.clientId === clientId, DEFAULT_REVOKE_EXISTING_GRANTS_BATCH_SIZE);
		for await (const found of grants) for (const { userId, grantId } of found) await this.revokeGrant(grantId, userId);
	}
	/**
	* Lists all authorization grants for a specific user with pagination support
	* Returns a summary of each grant without sensitive information
	* @param userId - The ID of the user whose grants to list
	* @param options - Optional pagination parameters (limit and cursor)
	* @returns A Promise resolving to the list result with grant summaries and optional cursor
	*/
	async listUserGrants(userId, options) {
		const listOptions = { prefix: `grant:${userId}:` };
		if (options?.limit !== void 0) listOptions.limit = options.limit;
		if (options?.cursor !== void 0) listOptions.cursor = options.cursor;
		const isOwn = (key) => !key.name.slice(listOptions.prefix.length).includes(":");
		let response = await this.env.OAUTH_KV.list(listOptions);
		let ownKeys = response.keys.filter(isOwn);
		while (ownKeys.length === 0 && !response.list_complete) {
			response = await this.env.OAUTH_KV.list({
				...listOptions,
				cursor: response.cursor
			});
			ownKeys = response.keys.filter(isOwn);
		}
		const grantSummaries = [];
		const promises = ownKeys.map(async (key) => {
			const grantData = await this.env.OAUTH_KV.get(key.name, { type: "json" });
			if (grantData) {
				const summary = {
					id: grantData.id,
					clientId: grantData.clientId,
					userId: grantData.userId,
					scope: grantData.scope,
					metadata: grantData.metadata,
					createdAt: grantData.createdAt,
					expiresAt: grantData.expiresAt,
					redirectUri: grantData.redirectUri,
					resource: grantData.resource
				};
				grantSummaries.push(summary);
			}
		});
		await Promise.all(promises);
		return {
			items: grantSummaries,
			cursor: response.list_complete ? void 0 : response.cursor
		};
	}
	/**
	* Revokes an authorization grant and all its associated access tokens
	* @param grantId - The ID of the grant to revoke
	* @param userId - The ID of the user who owns the grant
	* @returns A Promise resolving when the revocation is confirmed.
	*/
	/** {@inheritDoc OAuthHelpers.describeConsent} */
	async describeConsent(authRequest) {
		const client = await this.lookupClient(authRequest.clientId);
		const isCimd = !!this.provider.options.clientIdMetadataDocumentEnabled && isClientIdMetadataDocumentUrl(authRequest.clientId);
		return describeConsent(client, authRequest, isCimd);
	}
	/** {@inheritDoc OAuthHelpers.isConsentRemembered} */
	isConsentRemembered(request, authRequest, remember) {
		return isConsentRemembered(this.provider.consentCookies, request, authRequest, remember);
	}
	/** {@inheritDoc OAuthHelpers.beginConsent} */
	beginConsent(authRequest) {
		return beginConsent(this.env.OAUTH_KV, this.provider.consentCookies, authRequest);
	}
	/** {@inheritDoc OAuthHelpers.approveConsent} */
	approveConsent(request, handle, options) {
		return approveConsent(this.env.OAUTH_KV, this.provider.consentCookies, this.provider.options.scopesSupported, request, handle, options);
	}
	/** {@inheritDoc OAuthHelpers.denyConsent} */
	denyConsent(request, handle, options) {
		return denyConsent(this.env.OAUTH_KV, this.provider.consentCookies, request, handle, options);
	}
	/** {@inheritDoc OAuthHelpers.beginUpstream} */
	beginUpstream(authRequest, options) {
		return beginUpstream(this.env.OAUTH_KV, this.provider.consentCookies, authRequest, options);
	}
	/** {@inheritDoc OAuthHelpers.finishUpstream} */
	finishUpstream(request) {
		return finishUpstream(this.env.OAUTH_KV, this.provider.consentCookies, request);
	}
	async revokeGrant(grantId, userId) {
		const grantKey = `grant:${userId}:${grantId}`;
		const tokenPrefix = `token:${userId}:${grantId}:`;
		let cursor;
		let allTokensDeleted = false;
		while (!allTokensDeleted) {
			const listOptions = { prefix: tokenPrefix };
			if (cursor) listOptions.cursor = cursor;
			const result = await this.env.OAUTH_KV.list(listOptions);
			if (result.keys.length > 0) await Promise.all(result.keys.map((key) => {
				return this.env.OAUTH_KV.delete(key.name);
			}));
			if (result.list_complete) allTokensDeleted = true;
			else cursor = result.cursor;
		}
		await this.env.OAUTH_KV.delete(grantKey);
	}
	/**
	* Decodes a token and returns token data with decrypted props
	* @param token - The token
	* @returns Promise resolving to token data with decrypted props, or null if token is invalid
	*/
	async unwrapToken(token) {
		return await this.provider.unwrapToken(token, this.env);
	}
	/**
	* Exchanges an existing access token for a new one with modified characteristics
	* Implements OAuth 2.0 Token Exchange (RFC 8693)
	* @param options - Options for token exchange including subject token and optional modifications
	* @returns Promise resolving to token response with new access token
	* @throws CimdFetchError when the grant's client ID is a CIMD URL whose document cannot be resolved
	*/
	async exchangeToken(options) {
		const tokenSummary = await this.unwrapToken(options.subjectToken);
		if (!tokenSummary) throw new Error("Invalid or expired subject token");
		const clientInfo = await this.lookupClient(tokenSummary.grant.clientId);
		if (!clientInfo) throw new Error("Client not found");
		return await this.provider.exchangeToken(options.subjectToken, options.scope, options.aud, options.expiresIn, clientInfo, this.env);
	}
	async purgeExpiredData(options) {
		const batchSize = options?.batchSize ?? DEFAULT_PURGE_BATCH_SIZE;
		const purgeOrphanedGrants = options?.purgeOrphanedGrants !== false;
		const purgeExpiredGrants = options?.purgeExpiredGrants !== false;
		const purgeOrphanedTokens = options?.purgeOrphanedTokens !== false;
		const start = parsePurgeCursor(options?.cursor);
		const now = Math.floor(Date.now() / 1e3);
		const result = {
			grantsChecked: 0,
			grantsPurged: 0,
			tokensChecked: 0,
			tokensPurged: 0,
			done: false
		};
		if (start.phase === "grants" && (purgeOrphanedGrants || purgeExpiredGrants)) {
			const knownGoodClients = /* @__PURE__ */ new Set();
			const knownMissingClients = /* @__PURE__ */ new Set();
			let grantCursor = start.kvCursor;
			let grantsDone = false;
			while (!grantsDone && result.grantsChecked < batchSize) {
				const listOptions = {
					prefix: "grant:",
					limit: Math.min(1e3, batchSize - result.grantsChecked)
				};
				if (grantCursor) listOptions.cursor = grantCursor;
				const page = await this.env.OAUTH_KV.list(listOptions);
				for (const key of page.keys) {
					if (result.grantsChecked >= batchSize) break;
					result.grantsChecked++;
					const grantData = await this.env.OAUTH_KV.get(key.name, { type: "json" });
					if (!grantData) continue;
					let shouldPurge = false;
					if (purgeExpiredGrants && grantData.expiresAt !== void 0 && now >= grantData.expiresAt) shouldPurge = true;
					if (!shouldPurge && purgeOrphanedGrants && !isClientIdMetadataDocumentUrl(grantData.clientId)) {
						if (knownMissingClients.has(grantData.clientId)) shouldPurge = true;
						else if (!knownGoodClients.has(grantData.clientId)) if (await this.env.OAUTH_KV.get(`client:${grantData.clientId}`, { type: "json" })) knownGoodClients.add(grantData.clientId);
						else {
							knownMissingClients.add(grantData.clientId);
							shouldPurge = true;
						}
					}
					if (shouldPurge) {
						await this.revokeGrant(grantData.id, grantData.userId);
						result.grantsPurged++;
					}
				}
				if (page.list_complete) grantsDone = true;
				else grantCursor = page.cursor;
			}
			if (!grantsDone) return {
				...result,
				cursor: `grants:${grantCursor ?? ""}`
			};
		}
		if (purgeOrphanedTokens) {
			const knownGoodGrants = /* @__PURE__ */ new Set();
			const knownMissingGrants = /* @__PURE__ */ new Set();
			let tokenCursor = start.phase === "tokens" ? start.kvCursor : void 0;
			let tokensDone = false;
			while (!tokensDone && result.tokensChecked < batchSize) {
				const listOptions = {
					prefix: "token:",
					limit: Math.min(1e3, batchSize - result.tokensChecked)
				};
				if (tokenCursor) listOptions.cursor = tokenCursor;
				const page = await this.env.OAUTH_KV.list(listOptions);
				for (const key of page.keys) {
					if (result.tokensChecked >= batchSize) break;
					result.tokensChecked++;
					const tokenData = await this.env.OAUTH_KV.get(key.name, { type: "json" });
					if (!tokenData) continue;
					const grantKey = `grant:${tokenData.userId}:${tokenData.grantId}`;
					if (knownMissingGrants.has(grantKey)) {
						await this.env.OAUTH_KV.delete(key.name);
						result.tokensPurged++;
					} else if (!knownGoodGrants.has(grantKey)) if (await this.env.OAUTH_KV.get(grantKey)) knownGoodGrants.add(grantKey);
					else {
						knownMissingGrants.add(grantKey);
						await this.env.OAUTH_KV.delete(key.name);
						result.tokensPurged++;
					}
				}
				if (page.list_complete) tokensDone = true;
				else tokenCursor = page.cursor;
			}
			if (!tokensDone) return {
				...result,
				cursor: `tokens:${tokenCursor ?? ""}`
			};
		}
		result.done = true;
		return result;
	}
};
/**
* Default export of the OAuth provider
* This allows users to import the library and use it directly as in the example
*/
var oauth_provider_default = OAuthProvider;

//#endregion
export { AuthorizationError, CimdFetchError, ExternalTokenError, GrantType, OAuthAuthorizationServer, OAuthError, OAuthProvider, OAuthResourceServer, authorizationErrorRedirect, oauth_provider_default as default, getOAuthApi, insufficientScope };