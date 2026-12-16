// Writes the owner's password hash to the file X_FITNESS_PASSWORD_HASH_FILE points at, through X-App's hash-password
// command, which asks at a terminal or reads stdin so the password never lands in argv or shell history.

import { hash_password_command } from "@x-tech-laboratories/x-app/server/hash_password";

await hash_password_command("X_FITNESS_PASSWORD_HASH_FILE");
