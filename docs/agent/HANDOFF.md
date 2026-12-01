# Передача следующей сессии

Состояние на 2026-12-01: сайт собран и проверен локально, не опубликован.

## Что готово к работе прямо сейчас

```bash
npm install
npm run sync     # данные из Google Sheets
npm run dev      # http://localhost:4321
npm run build    # dist/
```

## Что нужно от владельца магазина

1. **Часы работы и доставка.** В `src/config/site.ts` стоят предположительные «Ежедневно, 09:00 — 21:00»
   и «Доставка по городу — от 1 часа, самовывоз в день заказа». Подтвердите или пришлите верные.
2. **Фотографии.** 26 позиций без фото; загрузка — через Apps Script (`apps-script/README.md`)
   или вручную: положить файл в `public/photos/` и вписать `/photos/<файл>` в `photo_url`.
3. **Решение по хостингу.** GitHub Pages запрещает коммерческие витрины в правилах (см.
   `DECISIONS.md` D-005) и периодически недоступен у части провайдеров РФ. Альтернатива —
   Cloudflare Pages: переезд = загрузить `dist/`, поменять `SITE_URL`/`BASE_PATH`.
4. **Разрешение на публикацию.** Решение пользователя от 2026-12-01: пока не публиковать.
   Репозиторий существует только локально (3+ коммита), push и Pages не выполнялись.

## Как опубликовать (когда будет разрешение)

```bash
git init && git add . && git commit -m "Каталог цветочного магазина"
gh repo create <owner>/<repo> --public --source=. --push
gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow   # или через UI
gh variable set SHEET_ID -R <owner>/<repo> --body "<id таблицы>"
```

Дальше — push в `main`, workflow `Deploy` соберёт и опубликует. Свой домен: `public/CNAME` + DNS
и **Enforce HTTPS** (подробно в README).

## Технические заметки

- `BASE_URL` в Astro при `base="/repo"` приходит **без** завершающего слэша — в `BaseLayout.astro`
  он нормализуется. Если добавляете новые ссылки на `/fonts` или `/photos`, используйте
  `assetUrl()` из `src/lib/catalog.ts` или нормализуйте base так же.
- Данные на клиент попадают двумя путями: SSR-разметка карточек (без JS) и `catalog.json`,
  импортированный в `src/scripts/catalog.ts` (для диалога). При росте каталога до сотен позиций
  стоит заменить на отдельный JSON-файл и ленивую загрузку.
- `npm run build` тянет таблицу из сети; в CI сначала отдельный шаг `sync`, потом `build:offline`.
- Apps Script хранит токен в Script Properties; в репозитории секретов нет.

## Где смотреть историю решений

`REQUIREMENTS.md` → `PLAN.md` → `DECISIONS.md` → `PROGRESS.md` → `VERIFICATION.md`.
