# Child UI asset provenance

- forest-home.webp: generated from the user-selected forest camp UI reference; text and characters removed so real UI remains dynamic. 1920×1080, 153,838 bytes.
- forest-logo.webp: generated wordmark matching the selected forest art direction; transparent WebP, 800×260, 59,856 bytes.
- guide-spirit-xingya-v1.png: existing 星芽 identity asset retained.
- adventure-bold.ttf: Noto Sans SC, SIL Open Font License (license shipped at assets/fonts/OFL-NotoSansSC.txt). Official source https://github.com/google/fonts/tree/main/ofl/notosanssc ; instantiated at weight 800 and subset to project UI/content characters. 853,556 bytes. Original variable font kept only in private build workspace, not packaged.
- Small native navigation icons: Android framework drawable resources, tinted to the shared ink color.

All course names, questions, account names, points, focus, progress and controls are rendered dynamically, not baked into background images.

## 5.44 child hub

- hub-growth-v1.webp: generated growth treehouse and sprout spirit illustration, 136852 bytes.
- hub-rewards-v1.webp: generated treasure chest, gifts and hourglass illustration, 125308 bytes.
- hub-review-v1.webp: generated review trail, book and compass illustration, 135526 bytes.
- Built-in imagegen with the existing spirit and forest camp as references. Source PNG and complete prompts: docs/design/child-hub-5.44/. Native uses one current-page bitmap; WebP files only enter the APK. No text, scores or controls are baked into artwork.

## 5.45 learning journey

- `assets/adventure/hub-journey-v1.webp`: 1672 × 941, 158982 bytes. Forest study camp on the left, open area for live controls on the right. Shared by the child's native course catalog and web learning screens.
- Source and prompt: `docs/design/child-journey-5.45/`. The completed practice screen reuses the growth theme. The video itself has no illustrated overlay.
