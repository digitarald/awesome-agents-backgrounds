# Add a little atmosphere

Wallpapers, weird little worlds, and quiet backdrops are welcome. Keep the middle readable: chat goes on top. Submit only artwork you made or have permission to share.

## Submit a wallpaper

1. Open a pull request with your files in `assets/` and an entry in `catalog.json`.
2. Use a unique lowercase ID (for example, `my-wallpaper`) and provide three variants: `dark`, `light`, and `light-contrast`. A static wallpaper is welcome too; use the same file for animated and still downloads if it has no animation.
3. Include the full image, a 960 × 540 preview, and a full-size still for each variant. WebP is preferred; filenames must be lowercase and end in `.webp`. The initial wallpapers are 2560 × 1440 and 12-second loops, but other sizes and durations are fine.
4. Provide your GitHub handle as `author` and, if different, the `submittedBy` handle. Add `assistedBy` when relevant. Each variant needs useful `alt` text, not just a title.
5. Artwork is shared under [CC BY 4.0](LICENSE-ARTWORK); credit is shown in the gallery. If you aren't the creator, make sure the artwork can be redistributed under that license and credit the actual artist.

To regenerate stills and previews from the full images, and then generate the social cards:

```sh
python3 -m pip install Pillow==11.1.0
python3 scripts/previews.py
npm run social
```

Social cards are generated from the catalog and committed with the artwork. GitHub Actions also regenerates them before publishing. Each wallpaper gets a shareable page at `wallpapers/<id>/` with its own preview; no extra configuration is needed. For animated art, optionally set `socialFrame` on the dark variant to use a clearer frame than the gallery preview.

To check and preview the site (no npm dependencies):

```sh
npm test
npm start
```

GitHub Actions builds pull requests and deploys the gallery on pushes to `main`. No generated files need to be committed.
