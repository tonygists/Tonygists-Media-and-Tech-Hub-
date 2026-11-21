# Security Specification: TonyGists Media & Tech Hub

## 1. Data Invariants & Zero-Trust Constraints
- **Public Reading**: Blog posts, approved comments, tech services, products, portfolio, ads, and active site_settings are readable by anyone (authenticated or guest).
- **Admin Writes**: Collections `posts`, `services`, `products`, `portfolio`, `ads`, and `site_settings` can ONLY be written to (create, update, delete) if the user is authenticated, has `email_verified == true`, and their email is exactly `tonygists@gmail.com`.
- **Comments Management**:
  - Anyone can read comments.
  - Authenticated users (any email, verified) can create comments with their original identity, but only the admin can delete or update/approve them.
- **Inquiries**: Anyone (authenticated or guest) can submit inquiries. Once submitted, only the admin can read, update, or delete them.
- **Orders**: Authenticated users can view and write orders where physical ownerId/userId matches `request.auth.uid`. Admin has universal access.
- **Subscribers**: Anyone can add an email to the newsletter subscribers block. Only the admin can read/list subscribers.

## 2. The "Dirty Dozen" Malicious Payloads (Vulnerability Scenarios)
1. **Admin Spoofing on Posts**: A malicious user trying to post a blog article with a spoofed account.
2. **Ghost Field Update on Products**: A guest attempts to bypass products pricing by updating product fields directly.
3. **Comment Hijacking**: User attempts to update another user's approved comment or bypass approval status.
4. **Order Scraping**: An authenticated user requests all orders belonging to other users.
5. **Unauthorized Invoice Manipulation**: User tries to create an order marked 'paid' for ₦0.
6. **Newsletter Scraping**: Malicious user trying to read the email list of newsletter subscribers.
7. **Inquiry Sniffing**: A guest tries to list or read inbox inquiries containing customer emails and phone numbers.
8. **Admin-only Config Alteration**: A logged-in Google user attempts to alter `site_settings` hero titles to insert spam.
9. **Id Character Poisoning**: Malicious write with a 2MB long ID to cause resource exhaustion.
10. **Service Price Injection**: User attempts to update website development pricing field.
11. **Client Role Elevation**: A client attempts to modify their own Firestore representation to elevate themselves to 'admin'.
12. **Sitemap and Ad Interception**: Malicious guest attempts to disable or redirect advertisement banner targets.

## 3. Firestore Rules Verification Plan
All administrative actions and collection writes are shielded behind the verified email test:
`request.auth.token.email == "tonygists@gmail.com" && request.auth.token.email_verified == true`.
Normal clients can only access their own orders `resource.data.userId == request.auth.uid` and write comments/inquiries within size boundaries.
