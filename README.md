# BSLamp — разработка и доработка 1С

Сайт студии [bslamp.ru](https://bslamp.ru): Vite + Three.js + GSAP, 3D-склад с пролётом камеры.

[![Главная bslamp.ru](docs/main.jpg)](https://bslamp.ru)

Вместо обычной прокрутки посетитель едет по складу: разделы сайта стоят на стендах между стеллажами. Есть тёмная и светлая темы, русская и английская версии, отдельная раскладка для телефона.

| Услуги | Кейсы | Как работаем |
|---|---|---|
| ![Услуги](docs/services.jpg) | ![Кейсы](docs/cases.jpg) | ![Как работаем](docs/process.jpg) |

## Запуск

```bash
npm install
npm run dev     # разработка
npm run build   # сборка в dist/
```

Публикация — GitHub Pages из ветки `gh-pages` (собранный `dist/`): `npm run deploy`.
Тексты, цены и контакты — в `src/content.js`. 3D-модели — Sketchfab, CC BY 4.0 (авторы указаны на сайте).
