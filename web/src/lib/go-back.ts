// WEB VERSION (owner, 2026-12-02): "Back" that always goes somewhere. After the browser reloads the page (Safari does
// it to a tab left in the background, e.g. while recording a screen video) the app has no screen to go back to, and
// router.back() failed: Discard showed an error again and again. Then it opens the main screen (or the given page).
import { router, type Href } from 'expo-router';

export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
