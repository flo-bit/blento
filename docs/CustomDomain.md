# Custom domains

1. In the editor, open **Site settings → Domains → Add domain**. Enter a name such as `www.example.com`, without a path.
2. In your domain provider’s DNS settings, add a **CNAME** for `www.example.com` pointing to `blento-proxy.fly.dev`. If your provider fills in `example.com`, enter just `www` as the name. On Cloudflare, choose **DNS only**. For a root domain like `example.com`, your provider must support CNAME flattening. Otherwise use `www`.
3. Save the record and select **Verify and use in draft**. If the record isn't visible yet, check the name and target, wait a little and try again. Verification doesn't connect the domain.
4. Publish, then return to **Site settings → Domains → Connect**. This checks DNS again. If you're replacing a domain, connecting the new one disconnects the old one. Keep the old DNS record until the switch succeeds.
5. Open the connected domain to check HTTPS before sharing it. A new certificate can take time. If you switched domains, remove the old DNS record at your provider once the new address works.

For a free `atmo.page` address, see [Free subdomains](Subdomains.md).
