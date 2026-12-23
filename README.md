# סל-בטוח (SafeCart AI)

Interactive smart-cart shelf-scanning prototype built from the team's Figma designs (`מסך הראשי`) and Product Specification.

## Features
- **Screen 1 — Entry Screen (`מסך כניסה`):** Account NFC/QR sign-in (Shira & Yonatan, Daniel, Noa) or Guest Quick Shop with dietary restriction presets and custom restriction input.
- **Screen 2 — Shelf Scanning Screen (`מסך סריקת מדף`):**
  - **80% Camera View:** Real webcam feed first (`getUserMedia`) with automatic & 1-click fallback to the Figma panoramic shelf photo (`1216×680`), row-level category frames dynamically colored **Green (Allowed)**, **Yellow (Uncertain)**, and **Red (Prohibited)**, plus a flashing green shopping-list indicator.
  - **20% Right Side Menu:** Collapsible **Shopping List** (collapses to a single row with `▼`, expanding the **AI Suggestions & Q&A** section to fill the freed space) + live contextual AI pairing suggestions (try adding `דפי לזניה`!).
  - **Top Menu:** Left-side return to Entry Screen button + circular profile silhouette pop-up to view and toggle dietary restrictions live.
  - **Consistent Product Pop-ups:** Green (allowed + nutrition & price), Yellow (uncertain + animated Close-Up Ingredient Label Scanner that updates the product live to Green or Red), and Red (prohibited + same-size Safe Alternatives pop-up with shelf location & return button).
