// Applica il tema prima del primo disegno, per evitare il lampo bianco in modalità scura.
;(function () {
  var saved = null
  try {
    saved = localStorage.getItem('timbrature-theme')
  } catch (e) {}
  var dark = saved === 'dark' || (saved !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
})()
