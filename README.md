# Gato Simulator

**[Play Gato Simulator](https://znkim.github.io/gato-simulator/)**

Create a procedural 3D cat in your browser, customize its appearance, and watch it explore. The simulator uses Three.js and generates the cat from code.

![A cat in the Gato Simulator viewer](docs/screenshot.png)

## Run locally

```bash
npm ci
npm run dev
npm run build
```

Vite prints the local URL on startup. To open a specific cat and pose, append `?seed=123&age=0.2&anim=walk` to that URL. Age runs from 0 (a four-week-old kitten) to 1 (an adult).

## Play

- Use the body-part controls to customize the shape, coat, and eyes. Save a case in the browser or export it as a `.gato.json` file.
- Turn on **Pet**, then press and drag over the cat. Head strokes make it close its eyes and purr. Drag empty space to orbit.
- Turn on **Free roam** to let your cat wander, groom, or sleep. Use **Feed**, **Give yarn**, or **Give box** to give it something to do.
- Use **EN / 한국어** to switch the interface language without resetting your cat.
- Use **View → Export GLB** to export the rest-pose mesh, skeleton, skin weights, and baked coat and eye textures for Blender or another glTF viewer.

## Publish on GitHub Pages

Run `npm run build:pages` to write the static site to `docs/`. This keeps the screenshot and project notes and excludes local reference models under `public/ref/`. Use `develop` for ongoing work and merge tested changes, including the generated site, into `main` for release. In **Settings → Pages**, choose **Deploy from a branch** and select **main** and **/docs**. The project site is served at `https://znkim.github.io/gato-simulator/` when Pages is enabled.

## Project layout

| File | Role |
| --- | --- |
| `src/cat/genome.ts` | Seeded cat generation and coat genetics |
| `src/cat/rig.ts` | Age-dependent proportions, joint locations, and the 42-bone hierarchy |
| `src/cat/sdf.ts`, `src/cat/anatomy.ts` | Signed distance fields and anatomy |
| `src/cat/buildMesh.ts`, `src/cat/mesh.worker.ts` | Surface nets, skin weights, and background mesh generation |
| `src/cat/coatMaterial.ts` | Procedural coat markings and shell fur |
| `src/cat/mouth.ts`, `src/cat/nose.ts`, `src/cat/Cat.ts` | Facial geometry, eyes, whiskers, and skinned mesh assembly |
| `src/cat/animation.ts` | Procedural poses, gait, and facial movement |
| `src/roaming.ts`, `src/petting.ts` | Autonomous activities and touch interaction |
| `src/export.ts` | GLB export with baked coat and eye textures |

Kittens and adults share one bone hierarchy. Coat markings use canonical body coordinates to stay in place across different shapes. In the rest pose, +Y is up, +Z is forward, and +X is the cat's left. Shell fur and procedural motion run in the viewer.

Run `node tools/check-poses.mjs` to check paw contact across body types and `node tools/check-roaming.mjs` to verify play, box entry, and feeding.

[Support Gato Simulator on Buy Me a Coffee](https://buymeacoffee.com/znkim)
