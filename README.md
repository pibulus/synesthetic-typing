# JuicyTyping (`synesthetic-typing`)

Add gentle sparkles, trails, and ripples to any text box as people type.

Modular, framework-agnostic, and zero dependencies. Cherry-pick only the effect modules you want.

**[Try the live playground](https://pibulus.github.io/synesthetic-typing/demo/)**

![JuicyTyping interactive typing effects playground](screenshots/hero.png)

## Quick start
Load directly via jsDelivr (no build step required):

```html
<script type="module">
  import { JuicyTyping } from 'https://cdn.jsdelivr.net/gh/pibulus/synesthetic-typing/src/JuicyTyping.js';
  import { TrailModule } from 'https://cdn.jsdelivr.net/gh/pibulus/synesthetic-typing/src/modules/TrailModule.js';
  import { SparkleModule } from 'https://cdn.jsdelivr.net/gh/pibulus/synesthetic-typing/src/modules/SparkleModule.js';

  const juicy = new JuicyTyping();
  juicy.registerModule('trail', new TrailModule());
  juicy.registerModule('sparkle', new SparkleModule());
  juicy.init().then(() => {
    juicy.enableModule('trail');
    juicy.enableModule('sparkle');
  });
</script>
```

Or run the playground locally:

```bash
git clone https://github.com/pibulus/synesthetic-typing.git
cd synesthetic-typing
npm run demo
```

## Deep dive
- Theme presets, module options, custom hooks, and framework examples live in [`docs/API.md`](./docs/API.md).

## License
[MIT](LICENSE). Built by [Pablo](https://madebypablo.app) in Melbourne and Bangkok.
