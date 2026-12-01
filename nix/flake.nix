{
  description = "X-Fitness — workouts, diet and body measurements, synced through your own server";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    x-app.url = "github:x-tech-laboratories/X-App";
    x-webview = {
      url = "github:x-tech-laboratories/X-WebView";
      inputs.nixpkgs.follows = "nixpkgs";
      inputs.flake-utils.follows = "flake-utils";
    };
  };

  outputs = { self, nixpkgs, flake-utils, x-app, x-webview }:
    let
      app = import ./app.nix;
    in
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs { inherit system; };
      in
      {
        packages = {
          default = x-app.lib.package pkgs app;
          desktop = x-app.lib.desktop_package pkgs app;
        } // nixpkgs.lib.optionalAttrs pkgs.stdenv.hostPlatform.isLinux {
          # The desktop app on X-WebView, for Linux phones such as the PinePhone that Chromium cannot draw on.
          webview = x-app.lib.webview_package x-webview pkgs app;
        };
        devShells.default = x-app.lib.shell pkgs app;
        devShells.android = x-app.lib.android_shell nixpkgs system;
        # The Android shell plus an emulator: `x-fitness-emulator` starts it, `x-fitness-emulator-install` builds and runs the app on it.
        devShells.android-emulator = x-app.lib.android_emulator_shell nixpkgs system app;
      }
    ) // {
      # X-App's services.x-fitness, whose admins file was passwordHashFile before X-Fitness ran on X-App's module.
      nixosModules.default = { lib, ... }: {
        imports = [
          (x-app.lib.module self app)
          (lib.mkRenamedOptionModule [ "services" "x-fitness" "passwordHashFile" ] [ "services" "x-fitness" "adminsFile" ])
        ];
      };
    };
}
