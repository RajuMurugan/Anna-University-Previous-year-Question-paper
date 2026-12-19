# Study2Success — Anna University Previous Year Question Papers (GitHub V3)

The website remains a GitHub project. **Do not upload or relocate the original PDFs.** The catalog on GitHub calls a small Node.js service in your existing Hostinger application. No PHP, public_html upload, or public PDF folder is required.

## 1. Your existing folder

From your Hostinger File Manager screenshot, the confirmed folder names are:

    study2success.com/
      Private_Folder/
        anna-university-pyqs/
          paper_0001.pdf
          paper_0002.pdf
          ...

Keep this folder unchanged. Case matters on Linux. The domain account **absolute** path is not visible in the screenshot; do not guess your username.

## 2. Upload the GitHub program

Extract this ZIP and commit its files at the root of your existing question-paper GitHub repository (not an extra nested ZIP or directory). Replace the existing eight frontend files with the new versions; add config.js and the backend/integration files. Keep the repository's existing history and Pages settings.

The root index.html works with GitHub Pages (Settings → Pages → deploy from branch, main / root, or your existing configuration). GitHub Pages runs the frontend only. It cannot invoke local Hostinger files or execute the Node API.

Catalog data supplied by the owner:
- papers.json: 3,888 records; unique numeric IDs 1–3888, original subject/department/semester/year data unchanged.
- available.json: original 3,850 mapped IDs retained as a reference only. The frontend now trusts the live API, not this snapshot.
- A paper ID 1 always maps to paper_0001.pdf; ID 3888 maps to paper_3888.pdf. Missing IDs are disabled.

config.js defaults to https://study2success.com/api/pyqs and a provisional login URL https://study2success.com/login. Confirm the real login URL and exact GitHub Pages origin. Update config.js if the API is deployed at a different hostname/path. This public file contains no private server path.

**Important:** if the old GitHub repository contains PDFs, remove them from the latest tree (and any other public deployments). Existing Git history/forks/caches may still contain copies; deleting current files alone does not revoke previous access. The new ZIP includes no originals.

## 3. Integrate with your existing Hostinger website (intern)

Your screenshot shows Hostinger's Node.js application deployment manager. Do not replace the existing study2success.com application with the standalone test server.

### If the existing app uses Next.js App Router

1. Copy the complete backend/ folder beside app/ (or beside src/app/ if using src/).
2. Create app/api/pyqs/[action]/route.js (or src/app/api/pyqs/[action]/route.js) from integrations/nextjs/route.js. Check the relative import matches your app structure.
3. Retain your current package.json, build and start commands. Install the optional PDF rendering dependencies in the existing app's package.json, not by overwriting it:
   
       npm install pdfjs-dist@6.5.438 @napi-rs/canvas

   Keep and review the generated lockfile. If required by the framework, add these packages to the existing next.config serverExternalPackages list, preserving the other settings. Use Node 22.13+ or a supported newer version. Verify native canvas installation in the Hostinger build/runtime. If both Poppler commands are available, the service can use them instead (see render configuration below); for Next.js keep the npm dependencies resolvable during build.
4. In Hostinger → Environment variables, set PYQ_PDF_DIR to the real absolute path to the existing private directory. The typical Hostinger Node domain layout is:

       /home/YOUR_USERNAME/domains/study2success.com/Private_Folder/anna-university-pyqs

   Replace YOUR_USERNAME with the real account username. Obtain the path from Hostinger SSH or hosting settings. No need to rename files or move the directory.
5. Set PYQ_ALLOWED_ORIGINS to the comma-separated exact allowed browser origins (scheme + hostname, no path), e.g. https://rajumurugan.github.io,https://study2success.com,https://www.study2success.com. If the GitHub account or domain is different, update this.
6. Connect backend/auth.mjs to the site's **existing server-side session verification** before enabling original PDF downloads (section 5).
7. Commit these changes into the existing site's deployment repository and deploy it from Hostinger. Do not manually edit hbuilds/current; managed deployment folders change between releases.

For other Node frameworks, mount GET and OPTIONS /api/pyqs/:action and adapt the framework request into the standard Web Request accepted by handlePyqRequest; return its Response status, headers and body. Pass the site's verified session function. The supplied server.mjs shows a working Node HTTP adapter and is intended for local/isolated testing, not to overwrite the current live site's start command.

### Preview renderer

- PYQ_RENDERER=auto (default): uses Poppler pdfinfo / pdftoppm if installed; otherwise uses the npm renderer.
- PYQ_RENDERER=poppler: use maintained, installed Poppler CLI tools. Set PYQ_PDFINFO_BIN / PYQ_PDFTOPPM_BIN only if custom executable locations are required.
- PYQ_RENDERER=pdfjs: use PDF.js + native canvas, without system Poppler. Install the dependencies above. Test against real question papers on the Hostinger deployment before releasing.

The API limits preview PDFs to 35 MiB and 100 pages; previews are rendered as JPEG at up to 1800 pixels on the longest edge. It caches recently rendered previews (48 MiB max per process), and limits concurrent rendering to four tasks; the frontend offers retry for a failed page. Set appropriate server resource limits and request rate limits at your hosting/proxy configuration, monitor logs and benchmark under expected load. Do not permit untrusted PDF uploads into this folder.

## 4. Verify the connection

After the Hostinger API has been deployed, open in a browser:

- https://study2success.com/api/pyqs/available — JSON object with IDs found in the private folder.
- https://study2success.com/api/pyqs/info?id=1 — page sizes of paper_0001.pdf.
- https://study2success.com/api/pyqs/page?id=1&page=1 — JPEG preview image, **not original PDF**.
- https://study2success.com/api/pyqs/download?id=1 — must return 401 when logged out.

If the availability endpoint returns 503, check the environment variable and read permission for the Node process. The API can also look in ancestor directories for the exact Private_Folder/anna-university-pyqs name, but the verified absolute setting is recommended. If available works and preview does not, check renderer installation and runtime logs. If it works on the domain but not on GitHub, check the API origin allowlist and browser network console. Do not make the private PDF directory a public static path.

Visit your existing GitHub Pages question-paper URL. Search CS3401 and select the first available result. Test filtering, scroll, next/previous, zoom, fullscreen, missing papers and mobile layout.

## 5. Login and original downloads

The supplied backend/auth.mjs deliberately returns false. Real login cannot be connected without knowing the current website's account/session implementation. Your intern should call the existing trusted server-side auth middleware/service and return true only when the request has a valid, non-expired student session and that student is permitted to download. Never trust a client flag, the presence of a cookie, an email URL parameter or a localStorage flag. Verify an actual session using your existing authentication provider.

The frontend opens the actual site's login and download in separate top-level tabs so the session remains first-party. If your login uses a bearer token held exclusively in JavaScript instead of a browser session cookie, the intern must integrate a download fetch flow within the authenticated website instead. Confirm the provisional login route in config.js.

Public preview is designed to return raster images only; it does not send the original PDF bytes to anonymous viewers. Screenshots and saved preview images cannot be prevented. The footer watermark is displayed by the viewer (not embedded in the preview images). The authenticated download endpoint sends the original PDF, not a modified/watermarked version.

## 6. Local test

With Node 22.13+ and either Poppler or npm dependencies (npm install):

    npm test
    npm start

Set PYQ_PDF_DIR in your shell to a local directory that contains renamed test PDFs, or create Private_Folder/anna-university-pyqs beside the project locally. For PowerShell:

    $env:PYQ_PDF_DIR = "C:\your\private\anna-university-pyqs"
    npm start

Then open http://localhost:8080. The standalone server exposes only an explicit list of static frontend assets. It does not serve the private directory. Downloads remain disabled until auth is integrated.

## 7. Test status and limits

- Original catalog/mapping data copied without modification; all 3,850 snapshot IDs match the catalog.
- Syntax checks completed. Automated API tests passed with a generated two-page test PDF using Poppler and using the installed local PDF.js 5.6.205 / canvas 0.1.100. The recommended patched PDF.js 6.5.438 dependency was not installed in the restricted test environment and must be validated by the intern.
- Browser-level end-to-end and live Hostinger checks are pending; the local Chromium executable was unavailable.
- Actual Hostinger absolute path, installed renderer, website auth/session implementation and domain API deployment need confirmation. No live site/repository has been modified.
- The supplied test confirms allowlisted CORS, actual file availability, image preview, missing/invalid IDs, rejected symlinks, denied anonymous and fake-login requests, and successful authorized download using a test-only verifier.

Official references:
- Hostinger Node deployment: https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/
- Next.js route handlers: https://nextjs.org/docs/app/getting-started/route-handlers
- PDF.js releases: https://github.com/mozilla/pdf.js/releases
