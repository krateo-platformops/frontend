# The security headers every answer carries (frontend#1463). Included by the server block and by every
# location of ui/nginx.conf that sets a header of its own: a location with an add_header inherits none from
# the server block, so each of those repeats this file. `always` puts them on error answers too. The
# values are variables, mapped in nginx.conf: empty (and so not sent) when an upstream already sent the header.
add_header X-Content-Type-Options $krateo_h_nosniff always;
add_header Content-Security-Policy $krateo_h_csp always;
add_header X-Frame-Options $krateo_h_xfo always;
add_header Referrer-Policy $krateo_h_referrer always;
add_header Permissions-Policy $krateo_h_permissions always;
