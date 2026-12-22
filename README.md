# octopad-web

Landing page for [OctoPad](https://github.com/SamVivan1/octopad-rs), an open source 8-key macropad.
Live at [octopad.samvivan.my.id](https://octopad.samvivan.my.id).

The 3D pad on the page works: click a key, tap it, or type C O D E B A S H. Single click, double click
and hold use the same timings as the firmware.

## Develop

```sh
npm install
npm run dev      # http://localhost:5180
npm test
npm run build    # output in dist/
```

Every push to `main` is tested, built and deployed to GitHub Pages.

## Credits

- The case in the photos and videos is a [model by 3Z3D on MakerWorld](https://makerworld.com/en/models/1899311-esp32-stream-cheap-deck-ble-usb-macro-keyboard).
  Its licence does not allow sharing the files, so the page uses a lookalike modelled in code. This repo contains no file from that model.
- Key switch model: Constantino Schillebeeckx, MIT (`public/models/switch-LICENSE.txt`).
- [three.js](https://threejs.org), MIT. Geist typeface, SIL Open Font License.
