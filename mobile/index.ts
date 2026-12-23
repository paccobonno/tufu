import 'react-native-url-polyfill/auto'
import './src/location'   // enregistre la tâche GPS d'arrière-plan avant le rendu
import './src/i18n'
import { registerRootComponent } from 'expo'
import App from './App'

registerRootComponent(App)
