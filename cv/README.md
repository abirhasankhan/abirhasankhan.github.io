# CV source

`cv.html` is the source of `public/AbirkhanCV.pdf` (the site's "Download CV" button).

To regenerate the PDF after editing, from the repo root:

```bash
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu \
  --no-pdf-header-footer --virtual-time-budget=8000 \
  --print-to-pdf="$(pwd -W)/public/AbirkhanCV.pdf" "file:///$(pwd -W)/cv/cv.html"
```

It loads Source Sans 3 from Google Fonts, so render it while online.
