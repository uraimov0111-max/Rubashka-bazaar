# Baseline
Har ikki buyruq o‘zgarishlardan oldin Windowsda exit 0 qaytardi.
```
node server/build.mjs
node integration/smoke.cjs
PASS: worker, real photos, disabled state, consent, origin, access, signed ticket, polling, mocked provider, rate errors
```
Smoke tashqi provayderga murojaat qilmaydi. git status --short --branch exit 1 (repository yo‘q). Lint va typecheck skriptlari mavjud emas edi.
