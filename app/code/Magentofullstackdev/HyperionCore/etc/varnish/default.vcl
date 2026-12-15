# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
# The revision of this file, raised with every change to it; `hyperion doctor --vcl` compares it with a deployed copy.
# hyperion-vcl-version: 1
vcl 4.1;

# =============================================================================
# Hyperion reference Varnish VCL (Varnish 7.4 to 8, Magento 2.4)
#
# Based on the VCL Magento generates for Varnish 6+ and extended for
# Hyperion's edge composition:
#
#   * Surrogate-Capability is advertised to the backend so
#     Magentofullstackdev\HyperionCore\Block\EsiFragment emits <esi:include>
#     instead of rendering inline.
#   * ESI parsing is enabled only for responses flagged X-Esi: 1 by
#     Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response\EsiMarkerPlugin
#     (stock Magento parses any text response). By default a failed
#     include inserts the fragment's error body into the page. With
#     -p feature=+esi_include_onerror (Varnish 7.3 and later) a failed
#     include marked onerror="continue" (EsiFragment's) is left out, but a
#     failed include without it (Magento's own ttl blocks) ends the page
#     where it stands.
#   * Hyperion's private fragment endpoints (/hyperion/minicart/fragment,
#     /hyperion/header/state, /hyperion/review_product/listajax, with or
#     without a store code in front) are passed through; its public fragments
#     (/hyperion/navigation/menu, /hyperion/category/filter,
#     /hyperion/catalog/search, /hyperion/search/suggest) are cached with the TTL their Cache-Control
#     carries, and the query string is sorted before hashing.
#   * Tag-based BAN purging keyed on X-Magento-Tags (Magento's
#     X-Magento-Tags-Pattern PURGE, sent by core's CacheInvalidate observer
#     on every clean_cache_by_tags: product, category and CMS saves,
#     repository writes, cache:clean full_page). A PURGE is accepted only
#     from the `purge` ACL and only when no proxy relayed it.
#   * Stale objects are served for at most 300 s past their TTL while the
#     origin is healthy (vcl_hit, same shape as Magento's VCL); the whole
#     grace of 3 days is used only while the health probe marks it sick. A
#     background refresh answered with a 5xx or a 429 is abandoned, so the
#     stale copy stays.
#   * The marker of an uncacheable answer (an error, a redirect, a private
#     response) lives 120 s with no grace and no keep, so crawled URLs that
#     are refused or redirected do not pile up in the transient storage.
#   * The cache verdict (X-Magento-Cache-Debug, Grace) and Hyperion's
#     internal markers (X-Hyperion-Fragment, X-Hyperion-Edge-Cache,
#     X-Hyperion-Suggest-Cache, X-Magento-Cache-Control) reach the client
#     only on a debug exchange: the origin flagged the response
#     X-Magento-Debug: 1 (Magento developer mode) or a client of the `debug`
#     ACL sent an X-Magento-Debug request header. The e2e scripts in
#     frontend/e2e send that request header to verify the cache layers, so
#     the address Varnish sees for them must be in the ACL; every other response
#     leaves vcl_deliver without those headers, so a visitor learns neither
#     which URLs are fragments nor whether an object was a hit.
#
# Before use: adapt `backend default` (host, port) to your origin, add your
# Magento hosts to the `purge` ACL and, if needed, a debugging host to the
# `debug` ACL. Magento must run with
# system/full_page_cache/caching_application = 2 and http_cache_hosts
# pointing at this Varnish.
#
# Browsers never cache HTML or fragments served through this VCL: only
# Varnish keeps them, so a BAN takes effect for every visitor at once.
#
# tests/ holds a varnishtest suite of this file: `sh tests/run.sh` on a host
# or in a container that has varnishd (the usage is in that script).
# =============================================================================

import std;

# ADAPT: host and port of the web server that runs Magento. "web" / "8080"
# are example values (the service name and port of a docker compose stack).
backend default {
    .host = "web";
    .port = "8080";
    .first_byte_timeout = 600s;
    .probe = {
        .url = "/health_check.php";
        .timeout = 2s;
        .interval = 5s;
        .window = 10;
        .threshold = 5;
    }
}

# Hosts allowed to send PURGE (cache BAN) requests. List ONLY the hosts that
# run Magento (PHP), one address per line. Never add a whole private range
# and never add the TLS proxy / load balancer in front of Varnish: requests
# relayed by it carry its address, which would let any visitor wipe the cache.
# Also reject the method at the edge, for nginx:
#     if ($request_method = PURGE) { return 405; }
acl purge {
    "localhost";
    "127.0.0.1";
    # ADAPT: your Magento hosts, for example:
    # "192.0.2.10";
}

# Hosts whose X-Magento-Debug request header gets a debug exchange (see the
# header of this file). The address is Varnish's peer: behind a TLS
# terminator or a load balancer every visitor shares that proxy's address,
# so listing it opens the debug exchange to everyone. On such a setup ask
# Varnish directly from a listed host, or run Magento in developer mode on a
# non-public copy. When that proxy runs on the Varnish host itself it
# connects from the loopback address: remove the two entries below (an
# empty ACL matches nobody), or every visitor may ask for a debug exchange.
acl debug {
    "localhost";
    "127.0.0.1";
    # ADAPT: hosts allowed to ask for the cache verdict, for example:
    # "192.0.2.20";
}

sub vcl_recv {
    # Tell the origin this edge can assemble ESI fragments.
    set req.http.Surrogate-Capability = "varnish=ESI/1.0";

    # Only the debug ACL may ask for a debug exchange; the header is removed
    # for everyone else, so it reaches neither the origin nor vcl_deliver.
    if (req.http.X-Magento-Debug && client.ip !~ debug) {
        unset req.http.X-Magento-Debug;
    }

    # Grace usage of this request, reported as the Grace header on debug
    # exchanges (set by vcl_hit).
    set req.http.grace = "none";

    if (req.restarts > 0) {
        set req.hash_always_miss = true;
    }

    if (req.method == "PURGE") {
        # Varnish appends the peer to X-Forwarded-For before vcl_recv, so a
        # list means a proxy relayed the request: a proxy on a host of the
        # ACL (the TLS terminator on the Magento host) would otherwise pass
        # any visitor's PURGE. Magento sends its purges directly.
        if (req.http.X-Forwarded-For ~ ",") {
            return (synth(405, "Method not allowed"));
        }
        if (client.ip !~ purge) {
            return (synth(405, "Method not allowed"));
        }
        if (!req.http.X-Magento-Tags-Pattern && !req.http.X-Pool) {
            return (synth(400, "X-Magento-Tags-Pattern or X-Pool header required"));
        }
        if (req.http.X-Magento-Tags-Pattern) {
            ban("obj.http.X-Magento-Tags ~ " + req.http.X-Magento-Tags-Pattern);
        }
        if (req.http.X-Pool) {
            ban("obj.http.X-Pool ~ " + req.http.X-Pool);
        }
        return (synth(200, "Purged"));
    }

    if (req.method != "GET" && req.method != "HEAD" &&
        req.method != "PUT" && req.method != "POST" &&
        req.method != "TRACE" && req.method != "OPTIONS" &&
        req.method != "DELETE") {
        return (pipe);
    }

    if (req.method != "GET" && req.method != "HEAD") {
        return (pass);
    }

    # Session-bound Magento areas.
    if (req.url ~ "/customer" || req.url ~ "/checkout" || req.url ~ "^/(pub/)?admin(/|$)") {
        return (pass);
    }

    # Hyperion private fragments: session data, never shared. Their
    # Cache-Control is already private/no-store; the explicit pass saves
    # the hit-for-miss marker. The optional segment is the store code of
    # stores that add it to their URLs. The search suggestions
    # (/hyperion/search/) are public and cached like the other public
    # fragments.
    if (req.url ~ "^/(pub/)?([a-z0-9_]+/)?hyperion/(minicart|header|review_product)/") {
        return (pass);
    }

    if (req.url ~ "^/(pub/)?(health_check.php)$") {
        return (pass);
    }

    set req.url = regsub(req.url, "^http[s]?://", "");
    std.collect(req.http.Cookie);

    if (req.url ~ "(\?|&)(gad_source|gad_campaignid|gbraid|wbraid|_gl|_ga|dclid|gclsrc|srsltid|msclkid|gclid|ttclid|twclid|li_fat_id|igshid|epik|yclid|cx|_kx|_ke|cof|siteurl|zanpid|fbclid|_branch_match_id|campid|ceneo_cid|clickId|customid|dm_i|ef_id|pcrid|redirect_mongo_id|redirect_log_mongo_id|s_kwcid|sb_referer_host|ScCid|tduid|mc_[a-z]+|utm_[a-z]+|_bta_[a-z]+|gdf[a-z]+|hsa_[a-z]+|mtm_[a-z]+|matomo_[a-z]+|pk_[a-z]+|piwik_[a-z]+|snrai_[a-z]+|trk_[a-z]+|mk[a-z]{3})=") {
        # Anchored on the separator, so a parameter whose name only ends with
        # a listed one (shop_gclid, ending with gclid) is kept.
        set req.url = regsuball(req.url, "(?<=[?&])(gad_source|gad_campaignid|gbraid|wbraid|_gl|_ga|dclid|gclsrc|srsltid|msclkid|gclid|ttclid|twclid|li_fat_id|igshid|epik|yclid|cx|_kx|_ke|cof|siteurl|zanpid|fbclid|_branch_match_id|campid|ceneo_cid|clickId|customid|dm_i|ef_id|pcrid|redirect_mongo_id|redirect_log_mongo_id|s_kwcid|sb_referer_host|ScCid|tduid|mc_[a-z]+|utm_[a-z]+|_bta_[a-z]+|gdf[a-z]+|hsa_[a-z]+|mtm_[a-z]+|matomo_[a-z]+|pk_[a-z]+|piwik_[a-z]+|snrai_[a-z]+|trk_[a-z]+|mk[a-z]{3})=[^&]*&?", "");
        set req.url = regsub(req.url, "[?|&]+$", "");
    }

    # One cache object per filter combination, whatever the parameter order:
    # ?color=49&size=168 and ?size=168&color=49 hash the same.
    set req.url = std.querysort(req.url);

    if (req.url ~ "^/(pub/)?(media|static)/") {
        return (pass);
    }

    if (req.url ~ "/graphql" && !req.http.X-Magento-Cache-Id && req.http.Authorization ~ "^Bearer") {
        return (pass);
    }

    return (hash);
}

sub vcl_hash {
    # The vary cookie is read the way PHP reads it: a cookie named exactly
    # X-Magento-Vary (at the start of the header or after "; "), the first one
    # when the header repeats it. A name that only ends with it (zX-Magento-Vary)
    # or a value that contains it is no vary cookie, here and in PHP.
    if ((req.url !~ "/graphql" || !req.http.X-Magento-Cache-Id) && req.http.cookie ~ "(^|;\s*)X-Magento-Vary=[^;]") {
        hash_data(regsub(req.http.cookie, "^(?:.*?;\s*)??X-Magento-Vary=([^;]+).*$", "\1"));
    }
    if (req.http.X-Forwarded-Proto) {
        hash_data(req.http.X-Forwarded-Proto);
    }
    if (req.url ~ "/graphql") {
        if (req.http.X-Magento-Cache-Id) {
            hash_data(req.http.X-Magento-Cache-Id);
            if (req.http.Authorization ~ "^Bearer") {
                hash_data("Authorized");
            }
        }
        if (req.http.Store)            { hash_data(req.http.Store); }
        if (req.http.Content-Currency) { hash_data(req.http.Content-Currency); }
    }
}

sub vcl_hit {
    if (obj.ttl >= 0s) {
        # Hit within TTL period
        return (deliver);
    }
    if (std.healthy(req.backend_hint)) {
        if (obj.ttl + 300s > 0s) {
            # Hit after TTL expiration, but within grace period
            set req.http.grace = "normal (healthy server)";
            return (deliver);
        } else {
            # Hit after TTL and grace expiration
            return (restart);
        }
    } else {
        # server is not healthy, retrieve from cache
        set req.http.grace = "unlimited (unhealthy server)";
        return (deliver);
    }
}

sub vcl_backend_response {
    # A background refresh of a stale object that fails (an error or the
    # rate limiter's 429) is dropped: the stale copy keeps being served in
    # grace instead of being replaced by the error's marker.
    if ((beresp.status >= 500 || beresp.status == 429) && bereq.is_bgfetch) {
        return (abandon);
    }

    set beresp.grace = 3d;

    # ESI: parse only the objects the origin flagged. EsiMarkerPlugin flags
    # every frontend response whose body contains <esi:include, the
    # includes of Magento's own ttl blocks too, so a fragment or an HTML
    # answer without one is delivered as it is, without parsing.
    if (beresp.http.X-Esi == "1") {
        set beresp.do_esi = true;
    }
    if (bereq.url ~ "\.js$" || beresp.http.content-type ~ "text") {
        set beresp.do_gzip = true;
    }
    # Debug exchange (see the header of this file): keep the origin's
    # Cache-Control visible next to the one vcl_deliver rewrites.
    if (beresp.http.X-Magento-Debug || bereq.http.X-Magento-Debug) {
        set beresp.http.X-Magento-Cache-Control = beresp.http.Cache-Control;
    }

    # An uncacheable answer leaves a marker (hit-for-miss) that is never
    # served: it only tells the next request for the same URL not to wait
    # for the one in flight. The marker keeps the response headers in the
    # transient storage for ttl + grace + keep, so it lives 120 s with no
    # grace and no keep. With the 3 days of grace above, a crawler walking
    # refused or redirecting URLs leaves one object per URL for days.
    if ((beresp.status != 200 && beresp.status != 404) || beresp.http.Cache-Control ~ "private") {
        set beresp.uncacheable = true;
        set beresp.ttl = 120s;
        set beresp.grace = 0s;
        set beresp.keep = 0s;
        return (deliver);
    }

    if (beresp.ttl > 0s && (bereq.method == "GET" || bereq.method == "HEAD")) {
        std.collect(beresp.http.set-cookie);
        if ((bereq.url !~ "/graphql" || !bereq.http.X-Magento-Cache-Id)
         && bereq.http.cookie !~ "(^|;\s*)X-Magento-Vary=[^;]"
         && beresp.http.set-cookie ~ "X-Magento-Vary=") {
            set beresp.ttl = 0s;
            set beresp.uncacheable = true;
        }
        unset beresp.http.set-cookie;
    }

    if (beresp.ttl <= 0s ||
        beresp.http.Surrogate-control ~ "no-store" ||
        (!beresp.http.Surrogate-Control && beresp.http.Cache-Control ~ "no-cache|no-store") ||
        beresp.http.Vary == "*") {
        set beresp.ttl = 120s;
        set beresp.grace = 0s;
        set beresp.keep = 0s;
        set beresp.uncacheable = true;
    }

    if (bereq.url ~ "/graphql" && bereq.http.X-Magento-Cache-Id && bereq.http.X-Magento-Cache-Id != beresp.http.X-Magento-Cache-Id) {
        set beresp.ttl = 0s;
        set beresp.grace = 0s;
        set beresp.keep = 0s;
        set beresp.uncacheable = true;
    }
    return (deliver);
}

sub vcl_deliver {
    # Cacheable HTML and fragments live in Varnish only. Browsers and
    # downstream proxies must not store them: a BAN cannot reach those copies
    # and they do not know the X-Magento-Vary cookie.
    if (resp.http.Cache-Control !~ "private"
        && req.url !~ "^/(pub/)?(media|static)/") {
        set resp.http.Pragma = "no-cache";
        set resp.http.Expires = "-1";
        set resp.http.Cache-Control = "no-store, no-cache, must-revalidate, max-age=0";
    }

    # The cache verdict and Hyperion's internal markers are delivered only
    # on a debug exchange: the origin flagged the response X-Magento-Debug: 1
    # (Magento developer mode) or a client of the debug ACL sent an
    # X-Magento-Debug request header (vcl_recv removes it for the others; the
    # e2e scripts in frontend/e2e send it to verify the cache layers).
    # Everyone else gets neither the verdict (timing-free cache probing) nor
    # the markers (they name the Hyperion fragment URLs).
    if (req.http.X-Magento-Debug || resp.http.X-Magento-Debug) {
        if (obj.uncacheable) {
            set resp.http.X-Magento-Cache-Debug = "UNCACHEABLE";
        } else if (obj.hits) {
            set resp.http.X-Magento-Cache-Debug = "HIT";
            set resp.http.Grace = req.http.grace;
        } else {
            set resp.http.X-Magento-Cache-Debug = "MISS";
        }
    } else {
        # Age stays: stripping it changes the browsers' freshness arithmetic for the
        # assets routed through this cache and costs a measurable layout shift on
        # warm reloads.
        unset resp.http.X-Hyperion-Fragment;
        unset resp.http.X-Hyperion-Edge-Cache;
        unset resp.http.X-Hyperion-Suggest-Cache;
        unset resp.http.X-Magento-Cache-Control;
    }

    unset resp.http.X-Magento-Debug;
    unset resp.http.X-Magento-Tags;
    unset resp.http.X-Esi;
    unset resp.http.X-Powered-By;
    unset resp.http.Server;
    unset resp.http.X-Varnish;
    unset resp.http.Via;
    unset resp.http.Link;
}
