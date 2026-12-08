// Expo config plugin: full-screen "sticky immersive" game mode for MainActivity.
//  - hides BOTH system bars (status + navigation / gesture bar); a swipe from the edge shows them briefly over
//    the game and they hide again by themselves (BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE)
//  - re-applied whenever the window regains focus or the app resumes (dialogs, recents, notifications)
//  - keeps the game clear of the camera punch-hole: the content view is padded by the display-cutout insets only
// Android 15+ forces edge-to-edge for apps targeting SDK 35, so without this the nav bar sits on top of the HUD.
const { withMainActivity } = require('expo/config-plugins');

const IMPORTS = [
  'android.os.Build',
  'android.view.View',
  'android.view.WindowManager',
  'androidx.core.view.ViewCompat',
  'androidx.core.view.WindowCompat',
  'androidx.core.view.WindowInsetsCompat',
  'androidx.core.view.WindowInsetsControllerCompat',
];

const BODY = `
  // ---- immersive game mode (plugins/withImmersive.js) ----
  private var cutoutHooked = false

  private fun hideSystemBars() {
    WindowCompat.setDecorFitsSystemWindows(window, false)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val lp = window.attributes
      lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      window.attributes = lp
    }
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
    if (!cutoutHooked) {
      cutoutHooked = true
      val content = findViewById<View>(android.R.id.content)
      ViewCompat.setOnApplyWindowInsetsListener(content) { v, insets ->
        val c = insets.getInsets(WindowInsetsCompat.Type.displayCutout())
        v.setPadding(c.left, c.top, c.right, c.bottom)
        insets
      }
      ViewCompat.requestApplyInsets(content)
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideSystemBars()
  }

  override fun onResume() {
    super.onResume()
    hideSystemBars()
  }
  // ---- end immersive game mode ----
`;

module.exports = function withImmersive(config) {
  return withMainActivity(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (cfg.modResults.language !== 'kt') throw new Error('withImmersive: expected a Kotlin MainActivity');
    if (src.includes('immersive game mode')) return cfg;
    const missing = IMPORTS.filter((i) => !new RegExp('^import ' + i.replace(/\./g, '\\.') + '\\s*$', 'm').test(src));
    src = src.replace(/^(package [^\n]+\n)/, (m) => m + missing.map((i) => `import ${i}`).join('\n') + '\n');
    const cls = /class MainActivity\s*:\s*ReactActivity\(\)\s*\{/;
    if (!cls.test(src)) throw new Error('withImmersive: MainActivity class header not found');
    if (/override fun onResume\(|override fun onWindowFocusChanged\(/.test(src)) throw new Error('withImmersive: MainActivity already overrides onResume/onWindowFocusChanged');
    src = src.replace(cls, (m) => m + '\n' + BODY);
    cfg.modResults.contents = src;
    return cfg;
  });
};
