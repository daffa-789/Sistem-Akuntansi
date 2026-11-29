import { mount } from 'svelte'
import './styles.css'
import App from './App.svelte'

const target = document.getElementById('root')
if (!target) {
  throw new Error('Elemen root #root tidak ditemukan di DOM.')
}

export default mount(App, { target })
