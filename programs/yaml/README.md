# The YAML reader

`js-yaml.mjs` is the file `dist/js-yaml.mjs` of the package [js-yaml](https://github.com/nodeca/js-yaml) 5.6.0, to the letter. Its licence is MIT and stands beside it in `LICENSE`.

It lies here so that our two programs fetch nothing while they hold a right. `reader.ts` compares its checksum before it starts it.

To take a newer one, wait until it is seven days old. Then:

1. Fetch the package with `npm pack js-yaml@VERSION`, and read what changed in `dist/js-yaml.mjs`.
2. Copy that file and `LICENSE` here.
3. Write the version here, and its checksum (`sha256sum js-yaml.mjs`) and version into `reader.ts`.
4. Run `npm test`.
