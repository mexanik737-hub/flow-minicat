# Передача следующей сессии

Состояние на 2026-12-02: сайт **опубликован** на GitHub Pages.

- Адрес: https://zelflower.ru/ (свой домен, Cloudflare DNS, HTTPS, Enforce HTTPS включён)
- Репозиторий: https://github.com/mexanik737-hub/flow-minicat (публичный, ветка `main`)
- Пайплайн: push в `main` → workflow `Deploy` → сборка и выкладка; плюс cron каждые 3 часа
  (пересборка из Google Sheets) и `repository_dispatch` типа `catalog-sync`.

## Что готово к работе прямо сейчас

```bash
npm install
npm run sync     # данные из Google Sheets
npm run dev      # http://localhost:4321
npm run build    # dist/
```

## Что нужно от владельца магазина

1. **Часы работы и доставка.** В `src/config/site.ts` стоят «Ежедневно, 09:00 — 20:00»
   и «Доставка по городу — от 1 часа, самовывоз в день заказа». Подтвердите или пришлите верные.
2. **Фотографии.** 7 позиций без фото (Эустома, Маттиола, Орхидея, Подсолнух, Георгин,
   Антирринум, «Свет свечи»). Загрузка — в таблице через **«Витрина → Менеджер товаров»**
   (фото и порядок хранятся в `src/data/photos.json`), либо вручную в `public/photos/`
   и `src/data/photos.json`.
3. **Хостинг: риск зафиксирован.** GitHub Pages формально запрещает коммерческие витрины
   (см. `DECISIONS.md` D-005). Владелец 2026-12-02 разрешил публикацию на GitHub Pages, зная
   об этом ограничении. Переезд на другой хостинг = загрузить `dist/` (артефакт `site-dist`
   в каждом прогоне) и поменять `SITE_URL`/`BASE_PATH`.
4. **Доступность из РФ.** IP-адреса GitHub Pages (185.199.108–111.153) у части провайдеров РФ
   периодически блокируются. Если владелец увидит недоступность — вариант переезда на
   Cloudflare Pages или свой домен с российским хостингом.

## Как обновить сайт

- Товары/цены/наличие: править таблицу — сайт сам пересоберётся в течение 3 часов
  (или вручную: Actions → `Deploy` → Run workflow).
- Тексты и дизайн: правка в репозитории → push в `main`.
- Свой домен: `public/CNAME` + DNS + Enforce HTTPS (подробно в README).

## Как опубликовать с нуля (историческая справка)

```bash
git init && git add . && git commit -m "Каталог цветочного магазина"
gh repo create <owner>/<repo> --public --source=. --push
gh api -X POST repos/<owner>/<repo>/pages -f build_type=workflow
```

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
