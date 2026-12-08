# KRITI '27 — Interactive Infographics Challenge

A mobile-first audience quiz application for 30 infographics presentations, five questions each, and two end-of-event awards.

## Included in this starter
- Delegate Google OAuth sign-in
- One submission per delegate per presentation
- Presentation-by-presentation question release
- Server-side answer evaluation through a PostgreSQL RPC
- Admin console to open/close a presentation
- CSV bulk question import
- Final presenter and delegate rankings, hidden until reveal
- CSV export of final results

## Important security/deployment note
This is a working application scaffold, not a deployed event service. Before using it with real delegates, complete the Supabase setup, test all role permissions, and deploy to a HTTPS domain. Never expose the Supabase service-role key in browser code.

## 1. Create Supabase project
1. Create a project at https://supabase.com.
2. Open SQL Editor and run `supabase/schema.sql`.
3. In Authentication → Providers, enable Google.
4. Configure Google OAuth credentials in Google Cloud Console.
5. Add the Supabase callback URL shown in Supabase Auth settings to the Google OAuth authorized redirect URIs.
6. In Supabase Auth → URL Configuration, add your local and production redirect URLs.

## 2. Configure environment
Copy `.env.example` to `.env.local` and fill:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SITE_URL`
- `ADMIN_EMAILS` (comma-separated exact Google email addresses)

The service role key is included as a reserved server-only environment variable for future trusted admin import tooling. Do not prefix it with `NEXT_PUBLIC_`.

### Admin database permissions
After running the schema, insert each organiser's Google email into the protected allowlist table:
```sql
insert into public.admin_users(email) values ('organizer@example.com');
```
Repeat for each authorised organiser. The database checks the signed-in Google email against this table for admin writes and result access. The `ADMIN_EMAILS` environment variable is a UI navigation guard only; the database allowlist is the security boundary. Keep the `admin_users` table inaccessible to delegates.

## 3. Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## 4. Add questions
The admin screen accepts 150 CSV rows with header:
```csv
presentation_number,question,option_a,option_b,option_c,option_d,correct_option
1,Which feature is most characteristic?,Option A,Option B,Option C,Option D,B
```
Use exactly five rows for each presentation. Keep question and option text free of commas in this simple CSV importer, or enhance the importer to use a robust CSV parser before production.

## 5. Deploy
Deploy the repository to Vercel. Add the same environment variables in Vercel, then add the production URL to Supabase Auth redirect URLs and Google OAuth settings.

## 6. Venue internet contingency
Google OAuth and cloud writes require internet. Do not advertise the current app as offline-capable.
For unreliable venue connectivity, plan one of these:
- Preferred: venue Wi-Fi with a dedicated internet uplink and a tested mobile hotspot backup.
- True offline/local-network mode: a laptop running a local event server + local database, with delegates connecting to a dedicated router SSID. Google login cannot be verified offline; use pre-issued one-time delegate codes and sync scores to Supabase after connectivity returns.

The local-network mode is a separate development phase and should be load-tested with 150 devices.

## 7. Mandatory pre-event tests
- 150 simultaneous logins / question loads / submissions
- One account cannot submit twice for one presentation
- A delegate cannot submit for a closed or inactive presentation
- Correct answers never appear in client responses
- Admin cannot accidentally leave two presentations open
- Results remain hidden until admin reveal
- Ties and incomplete submissions follow published rules
- Backup internet/hotspot and power tested

## Scoring definitions
- Presenter award: sum of correct answers across all delegate submissions for that presentation (maximum 5 × number of delegates who submitted).
- Delegate award: sum of correct answers across all 30 presentations (maximum 150).
- Missing presentation submissions count as zero for the delegate award.
