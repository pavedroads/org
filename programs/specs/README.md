# The words that everybody uses

`words.js` is the file `words.js` of [`company-specs`](https://github.com/pavedroads/company-specs), to the letter: which repositories are ours, which types an app can have, how the repository of an app is called, and which app lives in a repository.

It lies here so that our two programs fetch nothing while they hold a right. A test compares it with the package that `package.json` names by its commit. So never change it here.

To take a newer one:

1. `npm install --save-dev --save-exact "github:pavedroads/company-specs#COMMIT"`
2. `cp node_modules/@pavedroads/specs/words.js programs/specs/`
3. Run `npm test`.
