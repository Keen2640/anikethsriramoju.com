# anikethsriramoju.com

Personal site for Aniketh Sriramoju: CS at UT Dallas, computer vision, ML and full-stack software.

Built with React, TypeScript, Vite and [Motion](https://motion.dev). The hero is a canvas half-court drawn like a
computer-vision overlay (tracked player IDs, ball and rim detections, a perspective-mapped court). Visitors can grab
the ball and flick it at the rim with a mouse or a finger, or turn on **Play with your hand**: MediaPipe's hand
landmarker runs in the browser on the webcam feed; pinch to grab, flick up, let go to shoot. No video leaves the device.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
npm run preview  # serve the build locally
```

## Where the content comes from

All text lives in `src/data.ts`. Every claim comes from Aniketh's resume, and the NextRun numbers come from the
recorded test-set evaluations in the NextRun repo (`backend/eval`, read by `backend/src/nextrun_cv/model_metrics.py`):

| On the site | Source |
| --- | --- |
| 95% of shots caught, 0 false shots | shot recall 0.952 / precision 1.0 on 543 labelled NBA clips |
| 79% of clips with points exactly right | `exact_count_rate.points` = 0.794 on the same clips |
| Missed-ball rate 51% → 7% | ball recall 0.49 (original YOLOv8n) → 0.93 (YOLO26l), 8 test sets, 1,035 images |
| 0.3 ft median court-mapping error, 99% usable | 159 real test frames |
| Track IDs 2,045 → 434 for 150 players | SportsMOT basketball val, first tracker vs. current |

The email address is hidden until `profile.email` in `src/data.ts` is set.

## Deploy

Every push to `main` builds the site and publishes it with GitHub Pages (`.github/workflows/deploy.yml`).
It's live at https://keen2640.github.io/anikethsriramoju.com/ until the custom domain is connected.

### Connecting anikethsriramoju.com

1. Buy the domain at any registrar (Cloudflare, Porkbun, Namecheap, Squarespace...).
2. In the registrar's DNS settings, add:
   - four `A` records for `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - a `CNAME` record for `www` pointing to `keen2640.github.io`
3. Point Pages at the domain and rebuild, so the base path switches from `/anikethsriramoju.com/` to `/`:

   ```bash
   gh api -X PUT repos/Keen2640/anikethsriramoju.com/pages -f cname=anikethsriramoju.com
   gh workflow run deploy.yml -R Keen2640/anikethsriramoju.com
   ```

4. Once GitHub has issued the certificate (usually within an hour of DNS resolving), enforce HTTPS:

   ```bash
   gh api -X PUT repos/Keen2640/anikethsriramoju.com/pages -F https_enforced=true
   ```

Optional but recommended: verify the domain under GitHub **Settings → Pages → Verified domains**, so no other
account can claim it.
