# hyperion-vcl-version: 3
vcl 4.1;

sub vcl_deliver {
    # X-Hyperion-Comment is only named here.
    set resp.http.X-Hyperion-Cache = "HIT";
}
