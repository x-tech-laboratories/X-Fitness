# X-Fitness as X-App's Nix lib builds it; the flake and shell.nix both read it.
{
  name = "x-fitness";
  display_name = "X-Fitness";
  env_prefix = "X_FITNESS";
  src = ../.;
  description = "Workouts, diet and body measurements, synced through your own server";
  module_description = "a web app for workouts, diet and body measurements that its devices sync with";
  desktop_comment = "Workouts, diet and body measurements";
  desktop_categories = [ "Utility" "Sports" ];
  port = 7730;
  # The daemon's libp2p sync port, TCP and UDP, which the module's syncPort defaults to and openFirewall opens.
  sync_port = 23931;
  database_file = "fitness.db";
  sync_example = "https://fitness.example.org/api/";
  # Opens x-fitness://<page> links, such as a reminder's, in the desktop app.
  link_scheme = "x-fitness";
}
