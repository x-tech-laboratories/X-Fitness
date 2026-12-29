# ── X-App's part, written by npx x-app files ──
{
  description = "X-Fitness";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    x-app.url = "github:x-tech-laboratories/X-App";
    # Not following nixpkgs: WPE-Node's binary cache has WPE WebKit built against its own, which takes hours to build.
    wpe-node.url = "github:WPE-Node/wpe-node";
    # ── The app's own inputs go below ──
    # ── X-App's part, written by npx x-app files ──
  };

  outputs =
    inputs:
    inputs.nixpkgs.lib.recursiveUpdate (inputs.x-app.lib.app_flake inputs ../.) {
      # ── The app's own outputs, laid over X-App's, go below ──
      # ── X-App's part, written by npx x-app files ──
    };
}
# ── End of X-App's part ──
