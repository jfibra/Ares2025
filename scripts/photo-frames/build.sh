#!/bin/sh
# Turns frames.html into the three frame images in public/frames (1080 x 1080 drawn at twice
# the size, with a see-through window for the photo). Needs Google Chrome on a Mac, whose
# fonts (Avenir Next, Snell Roundhand) the frames are drawn with.
set -e
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../public/frames"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p "$out"
for n in 1 2 3; do
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --force-device-scale-factor=2 --window-size=1080,1080 --default-background-color=00000000 \
    --screenshot="$out/delegate-frame-$n.png" "file://$here/frames.html?f=$n" >/dev/null 2>&1
  echo "public/frames/delegate-frame-$n.png"
done
