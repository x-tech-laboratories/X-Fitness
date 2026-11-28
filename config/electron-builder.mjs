// The desktop app's AppImage and Flatpak bundle, from X-App's preset.

import { electron_builder_config } from '@x-tech-laboratories/x-app/config/electron_builder'

export default electron_builder_config({
  id: 'x-fitness',
  name: 'X-Fitness',
  app_id: 'com.xtechlaboratories.xfitness',
  comment: 'Workouts, diet and body measurements',
  categories: ['Utility', 'Sports'],
  link_scheme: 'x-fitness'
})
