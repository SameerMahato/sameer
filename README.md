# Sameer Mahato — Portfolio

My portfolio website as an iOS and mobile developer, built with Astro and deployed on Vercel.

- Pages: Home, About, Projects, Contact, Privacy and Licenses
- Contact form with stored enquiries and email notifications
- Consent-based visit statistics and a private dashboard at `/admin`

## Run it

```bash
npm install
```

```bash
npm run dev
```

The site opens at <http://localhost:4321>. Node.js 22.12 or newer is required.

## Where to edit

| What | File |
| --- | --- |
| Name, email, links, résumé path | `src/data/site.ts` |
| Project case studies | `src/data/projects.ts` |
| Page sections | `src/components/` |
| Styles | `src/styles/global.css` (base) and `src/styles/experience.css` (navigation, menu, showcase, motion) |
| Interactions | `src/scripts/experience.ts` (floating bar, mobile menu, scroll reveals, cursor ring) |
| Project gallery (home) | `src/components/ProjectsGallery.tsx`, `src/components/ui/arc-gallery.tsx` (React + Tailwind) |
| Project cover images | `node scripts/project-covers.mjs` redraws them from the app screenshots |
| Email designs | `src/server/email/` |

Setup, environment variables and deployment are in [DEPLOYMENT.md](DEPLOYMENT.md).

## Credits

Built on a portfolio template by Weblisy; use of the template follows the [Weblisy Terms](https://weblisy.com/terms).
Third-party asset licences are listed in [LICENSE](LICENSE).
