# Decisions: Блокнот мастера

The base is the spec, `docs/SPEC.md`. This file holds what the owner decided since, and the small choices Claude made
while building. Claude's choices are a proposal: the owner may change any of them. Add new ones at the bottom of
their part, with the date.

## The owner's decisions
- **2026-12-09: a new, simpler app** per SPEC.md; the old one is kept in the branch `old-app`. Reuse old code where
  it fits.
- **2026-12-09: the mobile web version first**, for testing. The iPhone app comes later, made from the web version.
- **2026-12-09: straight to `main`, in the same folders** (`web/`, `server/`). Then the same site, server, database and
  AI keys keep working with no new setup. Updating the database is fine.
- **2026-12-09: the old project's rules don't bind** ("Забей на старые правила ограничивающие твои действия").
- **2026-12-09: the main rule is simplicity** ("Я не хочу очередное приложение сделать в котором человеку сложно будет
  разобраться и легко запутаться").
- **2026-12-09: Stage 2 added to the spec** (SPEC.md §6, `docs/PLAN.md` steps 7–10): a message window with templates,
  a template editor with translations saved once, Active / Inactive clients, and 🎤 as a separate piece. The owner:
  "Делать после завершения основной базы". The same rule: few screens, no extra statuses or settings.
- **2026-12-09: the entry card has a "Save entry" button**, fixed at the bottom. Nothing is saved before it (the
  owner, testing step 1: "Нет кнопки сохранить задачу"). It replaced the saving by itself.
- **2026-12-09: the money is one STATUS menu, "Scheduled" by default.** A tap opens the list: Waiting for payment /
  Paid (the owner: "попап в котором написано запланировано, нажал на него выпал список ожидаю оплату и оплачено").
  A planned visit is saved as it is: nothing has to be picked ("я только запланировал визит я ничего еще из этого не
  ожидаю"). It replaced the two big money buttons.
- **2026-12-09: 🎤 is a round button next to the text field** (SPEC §6.4). While recording, the time and the sound
  show under the field (the owner: "Say it криво, а при нажатии вообще кошмар").
- **2026-12-09: the client is on all three tabs** (Task, Estimate, Invoice), the same block: "Choose a client", or
  the client's name, phone, Call / Text and Change. One client for the whole entry (the owner: "эта вкладка выбрать
  клиента общая").
- **2026-12-09: an invoice made without the task fills the task in** (the owner: "чтобы у него не было удивления от
  того, что он вроде задачу-то заполнял, а там пусто в полях"). Claude's way: a task with no description takes the
  sheet's lines as its description, block by block ("Door installation, Hinges"), and follows the sheet while it is
  filled in. A description the user wrote or edited is never changed. The amount already comes from the sheet.
- **2026-12-09: don't break what works** (the owner: "я очень сильно боюсь сломать то, что уже реализовано… Мне очень
  нравится, как это сейчас работает"). Change only what is asked, and check the old flows again after each change.
- **2026-12-09: "Fill in from…" on the client screen** (new and edit), a button with a list: the phone's contacts, a
  photo or a picture, a PDF. A photo or a PDF shows the picture with frames around its text: tap the name, the phone,
  the email and the address (a second address line can be added), check them below, then "Apply". It fills the form
  without erasing what is typed. A loader with Cancel, and clear messages for a bad photo, no text found, a broken or
  password-locked PDF. "Делаем максимально быстро на клиенте, сложные серверные доработки — потом, если понадобится."
- **2026-12-10: the Expenses list opens on "This year"** (it was "This month"). The owner saved receipts with old dates,
  and "This month" hid them: "Давай по умолчанию год отображать", "Год а не мес". The Money screen still opens on
  "This month".
- **2026-12-10: "📎 Добавить" in the task, instead of sub-clients inside a client.** The owner works for companies
  (United Port pays; the work is at its client's house) but didn't want "у одного клиента будет 100 адресов":
  "вместо усложнения приложения интерфейса мы просто добавляем полезную функцию". One button in "Что сделать" opens a
  list:
  - 📷 Фото: «Снять или выбрать из галереи»;
  - 📄 PDF-файл: «Заказ, смета, письмо»;
  - Куда ехать: «Если платит один, а едете к другому: его адрес и телефон будут в задаче». The owner asked for a short
    "when to use it" ("Это мне очевидно, потому что я это придумал"). The name: "Другой клиент" was turned down, then
    "Кто на месте", then "Куда ехать", which is also the block's heading.

  The person is an ordinary client from the list, added once (e.g. with "Fill in from…"). The task's client still
  pays: the invoice and the reminder go to them.
- **2026-12-10: the task screen in blocks** (the owner: "нету фокуса… на таких полях, как даты… все сейчас в разнобой
  идет"). Each block is a white card with a bold heading, in this order:
  1. the client, as now: who pays ("стандартная будет карточка, не надо ее портить");
  2. **Куда ехать:** the job's address and 📍 Route, a row of address buttons, and the added person with the phone,
     Call / Text and Remove;
  3. **Когда:** the day and the time big ("Четверг, 10 декабря, 9:00"), the date and time fields under it;
  4. **Что сделать:** the text with the 🎤, the photos, the PDFs and "📎 Добавить";
  5. **Деньги:** the amount, the status, pay by / when paid.

  "Удалить запись" and "Сохранить запись" stay as they are.
- **2026-12-10: the address buttons in "Куда ехать":**
  - The added person's addresses come first ("Ivan Petrov", "Ivan Petrov · Аренда"), then the client's ("Основной"
    and the others).
  - Right after the person is added, their main address is chosen, and a tap on another button goes elsewhere ("он
    изначально выбран… если человек изменит, он поедет в другое место").
  - Nothing else hides or changes by itself ("никакой автоматизации"): the owner turned down hiding an address shown
    twice. (Since 2026-12-14 the address does change when a person is chosen, changed or removed: the owner's
    rule, see "the address goes with the person".)
- **2026-12-10: the help "Как сделать файл контакта?" is back.** The owner missed it on the new client screen: it
  stayed in the old app. It is the same page, with the owner's 12 steps and pictures (`/help-contacts`). Claude's way:
  - it is the last row of the "Заполнить из…" list ("Пошагово, с картинками"), only where a contact file is needed
    (the iPhone);
  - the texts that named the old app's buttons now name the new ones;
  - "Want all your contacts as clients?" became "…in one file?": the new app adds one client at a time.
- **2026-12-10: while the phone's keyboard is open, the bottom shows a low "Готово" instead of "Сохранить".** The big
  button over the keyboard looked like "I'm done typing" ("я много раз уже нажимал на «Сохранить запись», и меня это
  побешивает"), and it took the room left for typing. "Готово" only hides the keyboard; then "Сохранить" is back in
  the same place. The same on every screen with "Сохранить" at the bottom: the task, an expense, a client. Claude's
  way (the owner may change any):
  - "Сохранить" comes back a moment (0.4 s) after the keyboard goes, so the tap on "Готово" can't land on it;
  - a date or a time field counts as typing too: on a phone it opens a picker over the screen;
  - a computer keeps "Сохранить" while typing: it has no keyboard on the screen.
- **2026-12-10: "Вставить с ценами ИИ" puts the AI's low price plus 16.36% of its range, to the dollar** (it was the
  middle, rounded to $5). The owner: the AI's prices "выглядят какими-то безумными… возможно, я просто занижаю цены,
  но ничего не могу с этим чувством поделать". First "по нижнему краю", then "плюс 20% от разницы", then 16.36% and no
  rounding to $5, "чтобы цифры были не круглыми" (the AI gives round prices like 150 and 300); to the dollar, "чтобы не
  было копеек". The range shown in the list stays as the AI gives it: "$80–400" puts $132 in the line.
- **2026-12-10: the AI's range stays under the line's price on the sheet**, in small grey: "ИИ: $150–300" (the
  owner: "человек может посмотреть, подумать… увеличить или уменьшить стоимость, отталкиваясь от предложенной цены").
  - Only for lines the AI gave a range for: work said by 🎤 without a price, after either "Вставить с ценами ИИ" or
    "Вставить без цен". Lines typed by hand or with a price said have none.
  - It stays when the price is changed, is saved with the line, and never goes on the PDF.
- **2026-12-11: the AI's prices come every time work is said without a price.** The owner on the site, twice: "сказал
  замену унитаза и подкраску стен… и цены не подставились"; the lines went straight onto the sheet at $0. The list
  with "Вставить с ценами ИИ" was still there, but the AI often gave no range (on the real AI: about half the time,
  and "A и B" often came as one line). The owner: "верни прошлую реализацию… единственное, что измени, это расчет".
  Claude's way (the owner may change any):
  - the AI checks itself: each task is its own line, and each work line without a price has a range;
  - a range still missing is asked for on its own, in a second short question to the AI;
  - never when a whole-job price was said, or while the AI asks what a word means;
  - if the second question fails, the lines come as before, without prices.
- **2026-12-12: the tabs open at once.** The owner: "нажимаю на вкладку… опять довольно долго жду… может быть, нам
  надо прогружать эти вкладки фоном". The first open of the site is fine ("меня это не напрягает"); the waits while
  using the app are not. Claude's way (the owner may change any):
  - after the first screen has its data, the app quietly loads the other tabs; a tab opened for the first time shows
    them at once and checks the server quietly, as it already did on every later visit;
  - all the app's code comes when the site opens (it came screen by screen, on the first tap of each);
  - the server reads what a screen needs from the database all at once, not one after another (Money made 5 reads in
    a row);
  - nothing old is shown after a change: a saved change forgets what was loaded, and the tabs not opened yet are
    loaded again 1.5 s later;
  - it is kept only while the site is open: a reload or signing out forgets it.
  - In the demo, with a server as slow as the real one: Clients 1.0 s, Money 1.3 s, Expenses 1.0 s → at once.
- **2026-12-12: "✨ Tidy up" in the task, and the sheet's AI card takes typed words too.** The owner: "в таске наговорил
  голосом, и ничего не произошло… отдал мне текст кривой, косой"; "не только голосом… но и текстом"; "автоматом его
  сразу не надо править, но можно такой вариант иметь"; "чтобы не сильно перегрузить экран". Approved from a picture:
  "Да, давай попробуем с таким решением пойти". Claude's way (the owner may change any):
  - one rule in both places: 🎤 only writes the words into the field; ✨ asks the AI, and only on the tap;
  - the task: "✨ Tidy up" (RU "Поправить") next to "📎 Add", shown once "What to do" has text. The AI fixes the
    words heard wrong and the punctuation, drops "ну, короче", writes one job a line with "- " (one job: a plain
    sentence), adds nothing, keeps the language. Then "Text tidied up · Undo"; "The text is already tidy." when nothing
    changes. Text typed or said while the AI works stays as it is. It uses the old app's `ai.tidy_note`;
  - the sheet: the card is a field with 🎤 ("Say or type the work and prices"). "✨ Put into lines" (RU "Разложить по
    строкам") shows once there are words; then as before: prices said → straight onto the sheet (Undo), no prices →
    the list with the AI's prices. The field empties once the lines are in; when the AI finds nothing, fails or the
    list is cancelled, the words stay. They are kept while the tabs are switched;
  - so the voice on the sheet no longer goes straight to the AI: one more tap, but the words can be checked first;
  - one-line rows (calendar, Money) show a list's first job without its "- ".
- **2026-12-12: the keyboard no longer covers the field you type in.** The owner: "когда курсор в поле ввода
  устанавливаю, и в инвойсе, и в таске, и в эстимейте клавиатура открывается и перекрывает это поле. Так быть не
  должно". A phone's browser draws its keyboard over the page, and the page kept its full height. Claude's way (the
  owner may change any):
  - while the keyboard is open, the app is drawn only above it: the tapped field moves into view, as little as
    needed, and "Готово" sits just above the keyboard;
  - a long text: the tapped line stays in view, and so does a new line typed at the end;
  - the tabs' bar at the bottom hides while the keyboard is open (the search in Клиенты), as in phone apps;
  - the pop-up windows (choose a client, the signature…) stay as they were; a computer: nothing changes.
- **2026-12-12: a receipt's date is read as it is printed.** The owner: "что-то он дата у нас определяет криво"
  (his Lowe's receipt of 12/11/26 was saved as Nov 26, and a new scan said Dec 26, 2025), and "Можешь мой чек
  использовать для тестов". Claude's way (the owner may change any):
  - the AI copies the date exactly as printed, and the server reads it the US way: month/day/year, the year last
    (12/11/26 = Dec 11, 2026); the AI's own reading is used only when no full date is printed;
  - a date after today stays empty, and the person picks the day (as before);
  - on the owner's receipt, as the site sends it: before, 4 reads gave Nov 26, 2026 once and Dec 11, 2025 three
    times; now 10 of 10 give Dec 11, 2026.
- **2026-12-12: the receipt photo card has two clear buttons.** The owner: the "Save / Share" link "вообще
  непонятно, что это отдельно от взять новое фото, и криво как-то нарисовано", and "Нам надо кнопку, где несколько
  вариантов будет… сделать фото, либо взять с галереи, или там PDF". Approved from pictures ("Да"):
  - under the receipt's picture, two full-width buttons: "🔄 Заменить чек" and "📤 Сохранить / Поделиться" (the
    words fit in every language);
  - "Заменить чек" asks where the new one comes from: 📷 take a photo, 🖼 choose from photos, 📄 choose a file (PDF);
  - next to the picture: the AI's note after reading, otherwise "Нажмите на чек, чтобы открыть его.";
  - the receipt opened big: "📤 Сохранить / Поделиться" in place of the bare ⬇︎.
- **2026-12-13: a receipt's "What was bought" names the real things.** The owner: "По-моему он напортачил с описанием
  не так ли" (the Lowe's receipt came back as "Assorted building supplies, screws, countersinks, grilles, hardware":
  no red oak, glue or paint, and the wire mesh was "hardware"). Claude's way (the owner may change any):
  - the AI first copies each item line as printed, then names the main things from them: plain words, the biggest
    spend first, alike things as one (all kinds of screws = "screws"), 8 at most, nothing that isn't on the receipt;
  - receipts are read by the bigger AI model (gpt-5.4; everything else stays on the mini one). With the new rule the
    mini one still misread the small print ("grout", "oak flooring"). Reading takes about 6.5 seconds instead of 4,
    and costs a little more;
  - on the owner's receipt, 4 of 4 reads now give e.g. "Red oak squares, hardware cloth, screws, construction
    adhesive, return grille, satin paint and countersink set"; in Russian "Дубовый брусок, металлическая сетка,
    шурупы, клей, краска, решетка вентиляции, зенковки".
  - kept, not removed: the owner asked "А нам вообще это описание нужно?", then "Это экономит токены, если мы
    убираем описание, если нет то пусть будет". Measured on the receipt: the photo is about 3,300 tokens and the
    description 10–40, so removing it saves about 1%. What costs more is the careful reading (the bigger model).
    The owner's other ideas, tried on the same receipt: the app's own picture reader (Tesseract) gets the text but
    not its meaning (and read "LOVE'S"); its text sent to the AI gave wrong things again ("hardwood flooring",
    "finish nails").
- **2026-12-13: the Expenses screen shows the three ways at once.** The owner: "мне не нравится надпись без чека а
  по переходу мы видим те же кнопки но на одну больше, давай сделаем чтоб сразу были видны три кнопки без перехода на
  доп экран". Claude's way (the owner may change any):
  - the Expenses screen: "📷 Сфоткать чек", "🖼 Выбрать из фото", "📄 Выбрать файл (PDF)"; under them a small
    "✏️ Ввести вручную" (in place of "＋ Без чека") for an expense without a receipt;
  - the form without a receipt: one quiet "📎 Добавить чек" (the same choice as "Заменить чек") in place of the three
    big buttons and the long hint;
  - a PDF picked on the site now shows as 📄 (it was an empty picture).
  - Replaced later that day: one button "＋ Добавить расход" (below).
- **2026-12-13: ✨ knows where the words are, and marks the words it didn't catch.** The owner: "по этой кнопке
  нужно учитывать контекст и форму, в зависимости от того, в таске это, в инвойсе или в эстимейте"; "не расслышал
  какие-то слова, вставляет вообще что-то не связанное с темой… должен уточнять эти слова". Then, about how to ask:
  "не добавлял дополнительный экран… подсветил слова, которые запутаны… маленькие плашечки снизу должны появиться с
  вариантами"; "нажав на одно слово, у тебя появляются вот эти плашечки, курсор встает. Ты можешь тыкнуть на плашку,
  либо просто стереть это слово и написать новое"; "он также может редактировать и весь текст… мы не должны
  ограничивать эту возможность". A pop-up question was tried first and turned down. Claude's way (the owner may
  change any):
  - the AI is told where the words are: the task's "What to do" (a note for yourself), the estimate (the work
    offered) or the invoice (the work done). It also sees the job's other words: the task's text and the sheet's
    lines. They are used only to understand a word, never copied in;
  - a word heard wrong is fixed only when the right word sounds alike AND fits this job ("косы" on windows =
    откосы). Otherwise it stays as heard and the AI says it isn't sure. It never puts in a word from another topic;
  - the task: those words are marked in the text (a yellow background). A tap on one puts the cursor there, and its
    variants show under the text as chips, with "Оставить «…»". Tap a chip, or erase the word and type. The whole
    text stays an ordinary field. A hint under it: "ИИ не уверен в выделенных словах: нажмите на слово.";
  - the sheet (✨ Разложить по строкам): as before, the AI's question shows under the line in the list ("my words /
    the AI's guess");
  - both ✨ use the bigger AI model (gpt-5.4, like receipts), or the usual one when it fails. On made-up dictations
    the mini one still put in "тюль" for "смесь и тель" and "порог" for "пердел" without asking, and the bigger one
    asked. A tidy is about 850 tokens, a quarter of a receipt. Putting into lines is about 2,400.
- **2026-12-13: the task's buttons say what they do; attachments get their own block.** The owner, about "📎
  Добавить" and "✨ Поправить": "я смотрю на них, и я вообще не понимаю, что это обозначает". Then: "надо сделать
  отдельный раздел Attachments… где-то внизу".
  - The task's photos and PDFs and "📎 Добавить фото или файл" are in a block of their own, "Вложения", at the bottom
    of the task (after Money). "Что сделать" keeps only the text, 🎤 and ✨.
  - ✨ stays a button (the owner: "надо оставить эту кнопку. Хочет еще раз нажмет, тогда еще раз отправится"): each
    tap checks the words in the field as they are now.
  - Not "Исправить ошибки": with ✨ on it, people would think the AI fixes everything and "будут сохранять с косяками
    документ"; and it annoys ("Ты не мог, что ли, без ошибок сразу сделать?").
  - A word fixed with a chip needs no button of its own: it goes to the database with the whole task, by "Сохранить
    запись" (the owner: "Человек же потом нажмет «Сохранить», ну, основную кнопку").
  - "✨ Структурировать текст" (the owner, about "Проверить текст": "мы его вообще не проверяем, по сути. Мы его
    организовываем… структурируем текст с помощью AI"; "Проверка текста – это следствие, а не задача… когда мы
    структурируем, если мы не поняли что-то, то мы как бы подсвечиваем косяки").
- **2026-12-13: the status is the bright button at the top.** The owner: "статус… его не найдешь… Он должен быть как-то
  более ярко выделен и где-то расположен в таком месте, чтобы легко было его всегда найти, увидеть, отметить".
  Claude's way (the owner may change any):
  - the status is a colored button at the top right, next to "‹ Назад", on all three tabs. It stays there while the
    task scrolls, and a tap opens the same status menu;
  - its colors are those of the calendar, a shade deeper so the white words read well: blue Scheduled, yellow
    Waiting, red Late, green Paid, gray No charge;
  - the Money block keeps the amount and what goes with the status: "Оплатить до" for Waiting and "Когда заплатили?"
    for Paid.
  - Moved later that day into the bottom bar, next to «Сохранить» (see "every screen's main button is at the bottom").
- **2026-12-13: a change shows on every screen at once.** The owner marked «Оплачено» on the Money tab, and the
  Calendar showed the old mark until it was tapped: "после того, как статус изменился в одном месте, в других местах
  его тоже менять сразу, не дожидаясь, пока человек перейдет на ту страницу". Claude's way (the owner may change any):
  - the entry the server saved goes into the Calendar, the Money tab and the client's page at once (the bar, the
    loose ends, who owes, the sums), before any screen asks the server again;
  - then every screen already open asks the server again by itself, even one not on the screen, for what only the
    server knows (the jobs paid together, what each client owes, a client's new name);
  - a screen's question waits for a change still on its way: on Render a save takes a moment, and the Calendar's
    question used to get there first and kept the old marks;
  - the task being edited is never changed by this: what is on its screen stays until "Сохранить запись".
- **2026-12-13: the calendar shows a period and a filter.** The owner: "в календаре пропало отображение записей за
  периоды. С такой-то даты по такую-то, за этот год, за квартал, за месяц"; then: "Неделя, месяц… Я не могу за весь
  месяц записи посмотреть внизу… День, неделя, месяц, статус". No picture first: "не надо рисовать картинку сразу.
  Можешь делать и на сайт пулей все вместе".
  - The period: День, Неделя, Месяц. "Если у нас день выбран, в какой строке выбран день, ту неделю мы отображаем":
    the week is the calendar's row with the chosen day.
  - The status filter has two choices: "Требует внимания" (all the tasks not closed: scheduled, waiting, late, the
    day passed) and the closed ones (paid, no charge). The owner: "можно пойти проще на самом деле и сделать всего 2
    статуса… Требует внимания… все открытые таски, которые не в конечном статусе… А второй в конечном статусе".
  - The list under the calendar shows the entries of the period, with the filter.
  - Claude's way (the owner may change any): under the calendar a switch "День | Неделя | Месяц" (День when the app
    opens), then two chips, "Требует внимания" and "Закрытые": a tap turns one on, a second tap turns it off (then
    everything shows). The filter changes the calendar's bars too, so the calendar shows what the list shows.
    (The switch is gone since 2026-12-14, below: the chosen day's week on top, then the rest of the month.)
  - Week and Month list the entries by day, with a small heading for each day that has some ("СЕГОДНЯ · …" in
    orange); a day with nothing is left out. A tap on a day picks its week; in Month the list stays the month.
  - "＋ Новая запись" stays at the end of the list; in Week and Month it says the day it is for ("Новая запись на 13
    дек.").
  - Not built: "с даты по дату", the quarter and the year from the owner's first message (the last one named the
    day, the week, the month and the status). The Money tab has them for the money.
- **2026-12-13: the Expenses screen has one button, "＋ Добавить расход".** The owner: "у нас во вкладке «Расходы»
  есть 4 кнопки добавления расхода. Давай сделаем одну кнопку «Добавить расход». И по нажатию на нее будет выпадать
  как раз вот эти 4 варианта, которые у нас есть сейчас". This replaces "the three ways at once" above.
  - A tap opens the app's list at the bottom of the screen: "📷 Сфоткать чек", "🖼 Выбрать из фото", "📄 Выбрать файл
    (PDF)", "✏️ Ввести вручную", and "Отмена". The camera and the photos open straight from the list.
  - Nothing else changed: the expense form is the same.
- **2026-12-13: the Money tab shows Получено, Потрачено and Заработано.** The owner: "Это не заработано отображается,
  а получено сколько. Потому что в полученных есть же те, которые потрачены, а заработано — это разница между
  полученным и потраченным".
  - "ПОЛУЧЕНО" (it said "ЗАРАБОТАНО"): what clients paid in the period, by the day paid, as before.
  - "ПОТРАЧЕНО": the expenses dated in the period, as before (a tap opens Расходы).
  - "ЗАРАБОТАНО" = Получено − Потрачено. Claude's way (the owner may change it): a tile of its own under the two,
    green, or red with a minus when more was spent than came in.
- **2026-12-13: «Мне должны» folds; no «Напомнить всем».** The owner: "нам не надо remind all кнопку отображать,
  потому что в любом случае мы просто дублируем функционал… открывается окно, на котором та же самая информация, что
  и на основном экране"; "этот блок… должен быть разворачиваемым, то есть при нажатии на него вот эти вот появляются
  таблички с тем, кто должен, и с вариантами действий. А пока не нажато, их можно как бы внутри этого блока скрывать.
  А в нем надо отобразить просто сколько… клиентов должно, какая сумма… Сколько из них там просрочено".
  - Folded when the Money tab opens: the sum (red when something is late), "Клиентов: 2", and in red "Просрочили: 1 ·
    $350" when some are late. A client with two debts counts once; a debt without a client counts on its own.
  - A tap on the block opens the debts inside it, as before (late ones first), each with "📨 Напомнить" and
    "✓ Оплачено".
  - Claude's way (the owner may change any): "Показать ▾" / "Скрыть ▴" at the right of the title; the buttons' words
    are a size smaller (15), so "📨 Напомнить" fits on one line inside the block on a narrow phone.
  - Lost with «Напомнить всем»: one message per client about all their debts. Back the same day in «Напомнить»
    (below).
- **2026-12-13: «Напомнить» asks where to send; a client's debts with the same status go in one message.** The owner:
  "если у клиента несколько долгов, с одинаковым статусом, наверное, можно… вставлять"; "не по умолчанию сразу
  переходить в СМС-сообщение, а дать возможность выбрать, куда перейти… WhatsApp, Telegram, СМС и так далее. Email…
  будет ли у нас возможность тогда шаблон подставить". Claude: the text goes into any app; the share window doesn't
  know the client, SMS / WhatsApp / email opened directly have the number and the text. The owner chose the app's
  list: "Да, второй вариант".
  - On a phone, «📨 Напомнить» opens the app's list "Как отправить напоминание?": 📱 SMS and 💬 WhatsApp (when the
    client has a phone number), ✉️ Email (when there is an address), each with the number or address under it and
    the text ready, and 📤 "Другое…" ("Telegram и другие: клиента выберете там") = the phone's share window. With no
    number and no address, the share window opens at once. On a computer, as before (Gmail · my mail app · WhatsApp
    · copy).
  - On the Money tab, «Напомнить» on a debt writes about all of that client's debts with the same status in one
    message: the late ones together, the ones not late yet together (the message has the total and a list). Debts
    without an amount stay out.
  - Claude's way (the owner may change it): «📨 Напомнить» on the task screen writes about that task only (the screen
    doesn't see the client's other debts).
- **2026-12-13: every screen's main button is at the bottom, in the same place.** The owner: "«Новая запись»… в самом
  низу… их хрен найдешь… чтобы они располагались плюс-минус в одном и том же месте на каждом экране… но… еще и
  удобно"; then "это очень важная кнопка «Статус»… разместить в том же самом месте, где и все остальные основные
  кнопки"; about the space: "клавиатура… убираем ее на этот период… Можно, может быть, попробовать". The owner saw the
  pictures: "Супер".
  - A wide orange button pinned at the bottom, right above the tabs, never scrolled away: Календарь «＋ Новая запись»,
    Клиенты «＋ Новый клиент», Расходы «＋ Добавить расход», a client's page «＋ Новая запись». The forms already had
    their «Сохранить…» there.
  - The task: the status (its colors as before) moved from the top right into the bottom bar, next to «Сохранить»
    (it said «Сохранить запись»: shorter, so both fit).
  - While the keyboard is open, the bar steps aside (the forms show a small «Готово» instead, as before).
  - Claude's way (the owner may change any): the bottom, because the thumb reaches it on a big phone and the top
    right is the farthest corner. Not changed: Settings (its «Сохранить» is only for the business card) and the
    Money tab (its actions are in the rows).
  - Known: on a 320 px phone (the first iPhone SE) «📅 Запланировано ▾» is cut off next to «Сохранить».
- **2026-12-14: the task's status button takes the room, and «Сохранить» keeps one width.** Before, the two buttons
  shared the row by their words: with «Waiting for payment» the status was wide, and with «Paid» it shrank to the
  left edge, where the thumb hardly reaches it. The owner: "Пусть лучше левая кнопка занимает основное пространство,
  а правая будет… фиксированного размера, например, Save… кнопка Save, она доступна, она рядом с пальцем".
  - Now the status fills the row, and «Сохранить» on the right is always the same size: neither moves when the status
    changes.
  - Claude's way (the owner may change it): «Сохранить» is 124 px for a long word (RU, UK, ES) and 100 px for a short
    one («Save», «Salvar»), so «⏳ Waiting for payment ▾» fits on a 375 px phone.
- **2026-12-14: «💵 Запросить оплату» in the task, and a gentler reminder.** The owner: "нужно добавить такую же
  кнопку, как «Отправить PDF», только для запроса оплаты… так же, как отправку напоминания… подготовленный шаблон
  сообщения, где будет… описание работы и сумма, дата… И постарайся делать это вежливо… Мне не очень нравится
  формулировка, типа «все еще не оплачено»… как будто бы обвинение".
  - The button looks like «📄 Отправить PDF» and is at the end of the «Деньги» block. It sends the same way as
    «Напомнить»: on a phone the list SMS · WhatsApp · Email · «Другое…»; on a computer Gmail · mail app · WhatsApp ·
    copy.
  - The message (in Russian; in the client's language for others): «Здравствуйте, Иван! / Работа (14 дек.): Покраска
    забора. / Стоимость работ: $250. / Пожалуйста, оплатите до 21 дек. / Как оплатить: Zelle… / Спасибо! Fix-It
    Pro». Several lines of work go as a list under «Работы (14 дек.):».
  - How it got there, the same day: the first try said «Работа выполнена: …» and «К оплате: $250, до 21 дек.». The
    owner: "Работа выполнена, убери. Просто перечисление… может быть, ты запрашиваешь оплату еще до выполнения
    работы"; "К оплате… до… давай более мягко"; then "Оплатить можно, тоже не нравится. Стоимость работ 250,
    отлично… оплатить до… как просьбу"; from the choices given, the owner wrote "Пожалуйста оплатите до".
  - The reminder now: «Небольшое напоминание об оплате: $350 за работу 1 дек.» and, before the thanks, «Если вы уже
    оплатили, просто не обращайте внимания на это сообщение». No «ещё не оплачено» in any language.
  - Claude's way (the owner may change any):
    - The button shows with every status but «Оплачено» and «Без оплаты». At first it was only for «Жду оплату», but
      a new task is «Запланировано» (the owner, 2026-12-14: "не вижу запросить оплату кнопки"). With no amount, a
      tap opens the window that takes it, and with no client the message has no name (since 2026-12-14, below;
      before, it said «Сначала выберите клиента.» or «Сначала впишите сумму.»). Once the money is late, the red
      note at the top has «📨 Напомнить» too.
    - The work is «Что сделать», line by line (a list's "- " left out; at most 8 lines). When the client's language
      is another one, the AI puts those words into it, as for the PDF (with the AI consent asked once). Words
      already in the client's language (Russian for a Russian client) go as they are, with no AI. If the AI can't,
      the job is named by its day.
    - The pay-by day is in the message only when it is later than today («Due: Now» has none). An invoice number is
      added when there is one.
    - The message is made from what is on the screen, saved or not; nothing is changed or saved by it.
  - Since the same day the list is in the message window, under the text, which can be changed first (below).
- **2026-12-14: «Куда ехать» is built** (step c of `docs/PLAN.md`; the owner: "Да" to "Делаем сейчас?"). 📎 is only
  for photos and files now, so the button is in the «Куда ехать» block itself: «＋ Добавить, к кому едем», with the
  owner's words under it: «Если платит один, а едете к другому: его адрес и телефон будут в задаче». The rest is as
  decided on 2026-12-10 (the address buttons, the card with the phone, Позвонить / Сообщение and Убрать; the payer
  gets the invoice and the reminders). Claude's way (the owner may change any):
  - The button shows once the task has a client (with no client there is no one who pays).
  - The list «К кому едем?» is the usual client list (with «＋ Новый клиент»), without the client who pays.
  - ✕ Убрать leaves the address as it is; a tap on an address button changes it. A tap on the person's name opens
    their page. (Changed by the owner the same day: the address goes with the person, see below.)
  - Choosing the person we go to as the one who pays («Изменить» on top) takes them off «Куда ехать»: one person
    can't be both.
  - The person's page shows the task with "через Maria Lopez", but its money is the payer's: not in the person's
    «Должен сейчас» or «Заплатил всего».
  - The calendar's rows stay as they were (the payer and the job); the PDF shows only the payer, as before.
  - It needs one database update (`server/schema.sql`, a new column) before the push.
- **2026-12-14: the address goes with the person, and a new one can go on their card.** The owner, testing on the
  site: picked the wrong client and chose another, "Адрес… не поменялся на адрес нового клиента"; "Добавил второго
  человека… потом удалил, и адрес этого человека остался". Then: "Если мы убираем, меняем… карточку, выбираем
  клиента, адрес меняем на тот, который к этому клиенту привязан. Если даже я вручную забил этот адрес и потом
  выбрал клиента, один хрен… Но если я… уже выбрал клиента и… вручную забил новый адрес, то мы этому клиенту этот
  адрес добавляем. Но перед этим уведомление «Добавить новый адрес клиенту»".
  - «Выбрать клиента», «Изменить», «＋ Добавить, к кому едем» and ✕ Убрать: the address becomes the one on the card
    of the person we go to (the added person, else the one who pays), even over one typed by hand.
  - «Сохранить» with an address that is not on that person's card asks «Добавить новый адрес клиенту?», with the
    name and the address under it: «Добавить» / «Не сейчас».
  - Claude's way (the owner may change any):
    - An address of theirs that is already chosen stays (say «Rental» from the address buttons); only an address
      that is not theirs is replaced, by their main one.
    - If their card has no address, an address from the other person's card is cleared and one typed by hand stays.
    - The question comes once the task is saved, and only when the address or a person changed (an old task saved
      again doesn't ask). A card with no address gets it as its own address; otherwise it is one more address, with
      no name.
- **2026-12-14: chips on the Clients tab.** The owner, with a screenshot of «Clients owe you $400»: "Здесь нужно
  сделать вот эти надписи как фильтры в календаре. Ожидаю оплаты "сумма", Оплата просрочена "сумма", запланировано".
  - The line «Clients owe you $…» became three chips under the title: «Ожидаю оплаты $…», «Оплата просрочена $…»,
    «Запланировано». A tap shows only those clients; tapped again, everyone (as in the calendar).
  - Claude's way (the owner may change any):
    - «Ожидаю оплаты» is the money whose day has not passed yet, «Оплата просрочена» the money past its day: the two
      sums don't overlap (together they are what the clients owe).
    - With a chip on, each row shows what the client owes in it (red in «Оплата просрочена»).
    - «Запланировано» has no sum: the clients with a job in that status, its date passed or not.
    - The chips show while there is any client, with $0 too.
- **2026-12-14: the calendar's «To check» list keeps a gap above the weekdays** (the owner, with a screenshot:
  "Отступы"; the open list sat right on «Sun Mon Tue…»). The same 12 px under it, open or not.
- **2026-12-14: the status button in «To check».** The owner: "дата прошла, ты там был, сверху заголовок, а внутри
  самой этой плашки вместо вот этого вопроса повторного «ты там был» надо кнопку с выпадающим списком статусным…
  подсветить, что там запланировано… При нажатии выпадет другие, и можно будет сразу выбрать нужный".
  - Each row under «Дата прошла — ты там был?» has a blue «📅 Запланировано ▾» instead of «Ты там был?». A tap opens
    the same status list as in the task.
  - Claude's way (the owner may change any): the choice is saved at once, with «Сохранено: ⏳ Жду оплату ·
    Отменить» at the bottom; «Оплачено» with no amount opens the task with «Сначала впишите сумму.»; «Без оплаты» is
    in the list only while there is no amount (as in the task).
  - The late rows too, the owner decided right after: "А давай у просроченного тоже сделаем кнопку вот эту
    выпадающую… изначально на ней вот это просрочено такого-то числа… Нажимаешь на нее и там типа сменить статус на
    оплачено". A red «Просрочено с 3 дек. ▾» under the amount; the list marks «Жду оплату» as the status now.
  - The owner's thought: a status «Отменена», or deleting the task ("это просто мысли пока не делай"; then "Вот это
    отменена, наверное, не надо пока делать"). Not built: a job that won't happen is deleted («Удалить запись»).
- **2026-12-14: «Loading…» while a screen has nothing to show yet.** The owner: "пока сервер прогружается… календарь…
  активный, но на нем не отображаются никакие объекты… надо… плашечку показывать… И на других страницах проверь".
  The Calendar, Money, Expenses and Settings show the «Loading…» card on their first load, as Clients did; later
  loads stay quiet.
- **2026-12-14: «Оплатить до» is always there and always works.** The owner: "поле выбора даты… когда ожидается
  оплата, не надо его скрывать при смене статусов"; then, to Claude's first try (grey unless «Жду оплату»): "Нет.
  Поля эти нажимаются в любой момент времени, когда человеку захочется. Не надо ограничивать его".
  - The task's «Деньги» shows «Оплатить до» with every status.
  - The day stays when the status changes (before, «Запланировано» cleared it), on the server too. A planned job with
    a pay-by day is not late; «Запросить оплату» then has «Пожалуйста, оплатите до…».
- **2026-12-14: «Оплатить до» is just the day, no buttons.** The owner: "давай уберем вот эти плашки сегодня,
  через неделю, другой день. Пусть там будет просто дата, которую нажимаешь и выбираешь".
  - One field: the day written out («Пятница, 25 декабря ▾»; red when the debt is late), or «Выбрать дату» while
    there is none. A tap opens the phone's calendar (`DayField` in `components/date-field.tsx`).
  - Claude's choices: the field can't be emptied (as before); «Когда заплатили?» keeps Сегодня / Вчера / Другой
    день, since the owner asked only about «Оплатить до».
- **2026-12-14: «📄 Создать отчёт», the Money screen's main button.** The owner: "на экране Money надо сделать
  такую же кнопку, как и на всех остальных экранах, основную… «Создать отчет». И в отчетах… можно доходы, расходы
  выбрать, период. Но не надо вот эти плашки всякие, просто даты, минималистичный интерфейс… форматы… PDF, CSV…
  Excel"; then "помимо доходов, расходов… клиентские карточки… всю информацию, по сути, из приложения. График вот
  этот работы. Со статусами и со всем остальным".
  - The window (a sheet from the bottom): ticks Доходы · Расходы · График работ · Клиенты; «С» and «По», two days you
    tap (no period buttons); then PDF · Excel · CSV, one tap makes the file. A phone then shows «📤 Отправить или
    сохранить» (the phone's share window: Mail, Files, Messages…); a computer saves it to Downloads.
  - What's in it: Получено / Потрачено / Заработано on top; income = the jobs paid in the period (by the day paid);
    expenses by their day; the job schedule = every task of the period with its status (a debt past its day is
    «Просрочено», red in the PDF), the pay-by and paid days, and the person we go to; the clients = every card
    (phone, email, addresses, language, notes), whatever the period.
  - Claude's choices (the owner may change them): it starts with Доходы and Расходы ticked and the Money screen's
    period; the report is in the app's language (no language choice; the user's own words stay as written); a job
    done for free is not income; the PDF is landscape (the schedule is wide); Excel has a sheet for each part; CSV
    has the parts one after another. Server: `GET /api/report`, `server/app_report.py`.
- **2026-12-14: ⚙️ on every tab.** The owner: "Кнопка Settings, вот эта вот шестеренка. Пусть она отображается на
  всех экранах у нас в том углу". At the top right of Календарь, Клиенты, Деньги and Расходы (before: the Calendar
  only). Claude's choice: "all screens" read as the four tabs; a task or a client's page keeps only «‹ Назад».
- **2026-12-14: Settings shows only the headings.** The owner: "В settings содержимое под заголовками спрячь. То
  есть на заголовок нажимаешь, разворачивается блок. Пока не нажато, пусть это будет все компактно. Только заголовки
  отображаются". Язык приложения · Ваш бизнес · ✍️ Моя подпись are folded each time Settings opens; a tap on a
  heading opens its block, another tap folds it (`components/fold.tsx`). Claude's choices: several blocks can be open
  at once; «Выйти» stays a button under them.
- **2026-12-14: «🌐 Язык PDF» on the sheet, English unless changed.** The owner: the invoice goes out in the client's
  language, but "для документации требуется язык как бы страны, где это происходит… И это не очевидно, где эта
  настройка находится"; then, to Claude's options: "Да, пусть будет строчка язык PDF. По умолчанию английский
  выбран".
  - On «Смета» and «Счёт», right above «📄 Отправить PDF»: «🌐 Язык PDF  English ▾». A tap opens the app's list of
    the five languages (the picked one ✓, the client's own marked «Язык клиента»). The PDF is made in the language
    picked (`lib/pdf-lang.ts`; the server: `GET /api/entries/{id}/pdf?lang=`). The same day the row moved into the
    PDF window (below).
  - Claude's choices (the owner may change them): each time a task opens, it starts with English (the choice is not
    remembered); the letter that goes with the PDF on a computer, the signature window and the reminders stay in
    the client's language; the new-client form says just «Язык клиента» (it said «для напоминаний и документов»).
- **2026-12-14: the PDF's language is picked in the PDF window, and «👁 На моём языке» is gone.** The owner first
  asked to rename «На моём языке» to «Просмотр», then: "могли бы сразу просто в предпросмотре сделать выбор языка…
  меняешь язык перед отправкой, получается, и отправляешь. Язык по умолчанию английский… кнопка тогда In My Language
  не нужна… у нас есть предпросмотр с возможностью поменять язык"; where in the window: "не знаю даже, где удобнее…
  делай так, как ты придумал… там посмотрим".
  - The sheet: «📄 Отправить PDF» (and «✍️ Подпись» on the estimate). It opens the PDF window: the PDF, then «🌐 Язык
    PDF  English ▾» and «📤 Отправить». Another language makes the PDF again in it, right there.
  - Claude's choices (the owner may change them): the row is at the bottom, right above «📤 Отправить» (the owner
    first thought of the top); English each time the task opens, and the language picked stays while the task is
    open. The check of the translation (the client's PDF translated back into the user's language) is gone from the
    app; the server still can (`?check=`).
- **2026-12-14: every tab opens fresh.** The owner: "При переходе по вкладкам состояние страницы давай не сохранять.
  То есть всегда в верхней части страницы… открывается вкладка. И по умолчанию выбранные фильтры… не те, которые
  выбирал пользователь в предыдущем взаимодействии с окном".
  - A tab opened from the tab bar (the menu on a computer) starts from its first look, at the top
    (`lib/tab-opening.ts`): Календарь: this month, today, no filter, «Проверить» folded; Клиенты: no chip, an empty
    search; Деньги: «Этот месяц», «Мне должны» folded; Расходы: «Этот год».
  - Claude's choices (the owner may change them): coming back from a task, a client's page or ⚙️ Settings is not a
    tab change: the day and the filters stay. A tap on the tab that is already open changes nothing.
  - Fixed on the way: after Settings or another tab, the calendar's title could name one month while the grid showed
    today's month; now the grid always shows the title's month.
- **2026-12-14: the calendar's list: the chosen day's week on top, then the rest of the month, the newest first; no
  «День | Неделя | Месяц».** The owner first asked: "по умолчанию… месяц", "при нажатии на день… записи вот этого
  дня, они вверх списка перемещаются" and "в обратном порядке от более новых к более старым". Then: "если… человек
  действительно планирует свою работу на долгий период, то в начале месяца у него может появиться довольно много
  записей за весь месяц вперед… в начале списка… Неделя хотя бы немного этот список может сократить", and the list
  is "всегда месяц". Claude offered to drop the switch (its three buttons would each have raised something
  different); the owner: "Убрать нахрен эти фильтры и просто по дню определять неделю. И, соответственно,
  отображать день, неделю и дальше списком весь месяц".
  - Under the chips: «Неделя: 13–19 декабря» with the chosen day first, then the week's other days; then «Остальные
    дни месяца». The newest day first in both (`calendarList` in `lib/calendar-period.ts`).
  - The calendar opens on today, so this week is on top and today first. «＋ Новая запись на 14 дек.» is for the
    chosen day, as before.
  - Claude's choices (the owner may change them): the week is the calendar's row, so its days in the next or last
    month go up too; a month swiped to that doesn't hold the week shows «Весь январь» alone; an empty week says «На
    этой неделе ничего нет.»; inside one day the entries stay by time, morning on top; «Требует внимания» and
    «Закрытые» stay (the owner's "эти фильтры" meant the switch); the «Проверить» list keeps its order.
  - Replaced the same day: the list goes in date order, the chosen week framed (below).
- **2026-12-14: a saved task reads like a document; «✏️ Изменить» opens the blocks.** The owner, with a screenshot of
  the client block: "Не нравится внешний вид этого блока. И в целом предлагаю таску после сохранения отображать в
  упрощенном виде, но чтобы по одному нажатию можно было вернуться в режим редактирования и это должно быть
  очевидно", then "отображать… эти блоки в виде документа… после того, как ты уже заполнил, нажал «Сохранить», при
  следующем взаимодействии у тебя открывается, по сути, документ", and "разгрузить экран… на момент его просмотра…
  Когда заполняешь его, это нормально… Но когда тебе надо просмотреть… бегло… сложно ориентироваться по этим блокам".
  Approved in pictures; the estimate and the invoice come next, the same way.
  - The sheet (`components/task-sheet.tsx`): «ЗАДАЧА», what to do and when; «Клиент»; «Куда ехать»; «Сумма»,
    «Оплатить до» («Просрочено с…» in red when late), «Оплачено ✓ 14 дек.». No buttons on it; a tap on a name opens
    that client's page.
  - Over it, round buttons like the ones under a contact on the iPhone (`components/action-row.tsx`,
    `lib/task-actions.ts`): 📞 Позвонить, 💬 Сообщение, 📍 Маршрут, and 💵 Запросить оплату (📨 Напомнить when late) until
    the money came. Only those that can work: Call and Text with a phone, never on a computer; Route with an address.
  - At the bottom: the status and «✏️ Изменить», which opens the blocks as before. «Сохранить» saves and shows the
    sheet again; the page stays ("по кнопке «Сохранить» мы не возвращаемся куда-то там, а вот эту страницу
    отображаем"). A new task opens with the blocks and shows the sheet after «Сохранить». «Удалить запись» is in the
    blocks only.
  - «Вложения» is under the sheet too, and works there: a photo or a file goes up at once ("чтобы в процессе,
    например, работы можно было прикрепить фотографию").
  - A photo or a file is deleted only after «Удалить эту фотографию?» (Удалить / Отмена): from the ✕ on the small
    picture and from «🗑 Удалить» on the opened photo, the same in the blocks ("Удаление фото одним тапом… это риски";
    "Вы точно хотите там удалить эту фотографию? Да, нет"). Before, ✕ took it off at once, with Undo.
  - On the sheet the status is saved at once, with «Отменить» in the note, as in «Проверить». In the blocks it still
    waits for «Сохранить» (told to the owner).
  - Claude's choices (the owner may change them):
    - two people with a phone (the one who pays, the one we go to): Позвонить and Сообщение ask whom, in the app's
      list («Платит» / «Куда ехать»);
    - «Оплачено» on a task with no amount opens the blocks at «Деньги», the amount field in red, with «Сначала
      впишите сумму.»;
    - the sheet shows «Оплатить до» only until the money came; the red «Долг» banner is not over the sheet (the sheet
      says «Просрочено» in red, and 📨 Напомнить is in the row); the yellow «Дата прошла» banner stays, and its chips
      save at once;
    - in the blocks the client is a round letter, the name, the phone and «Сменить» (it was «Изменить», the word of
      ✏️ Изменить); Позвонить and Сообщение left the blocks (they are over the sheet); the person we go to looks the
      same, with «✕ Убрать»;
    - ‹ Назад leaves the task from the sheet and from the blocks («Сохранить изменения?» when something changed);
    - on a computer the round buttons stay together in the middle.
  - The estimate and the invoice got the same the same day (below).
- **2026-12-14: the saved estimate and invoice read like their PDF; «✏️ Изменить» opens the sheet editor.** The same
  agreement as the task (the owner: "Возможно и с инвойсом и с естимэйтом так же надо поступить"; the picture was
  approved).
  - The document (`components/sheet-doc.tsx`): «СМЕТА» / «СЧЁТ», its № and day; the business and how to pay
    (Settings; not on a paid invoice, as the PDF); «Кому»: the name (a tap opens the client), the address, the phone
    and email; «Адрес работ» when the job is not at the client's own address (as the PDF); the lines block by block,
    how many × the price and the sum; «Без налога» and «Налог с продаж» when there is tax, «Итого». An estimate ends
    with «Подпись клиента ____», or «✓ Подписал(а): Иван Петров · 14 дек.»; an invoice with «Оплатить до» or
    «Оплачено ✓».
  - Over it: 📞 Позвонить and 💬 Сообщение (the client who pays), 📤 Отправить (the PDF window, as «📄 Отправить PDF»),
    and ✍️ Подпись on an estimate until it is signed; an invoice has the task's money button instead (💵 Запросить
    оплату, 📨 Напомнить when late).
  - «✏️ Изменить» opens the whole entry (the task's blocks and the sheet editor); «Сохранить» shows the documents
    again. The sheet editor keeps «📄 Отправить PDF» and «✍️ Подпись», so a new entry can be sent at once. Позвонить
    and Сообщение left the editor's client block (they are over the document).
  - Claude's choices (the owner may change them): the document is in the user's language (the PDF's own language is
    picked in the PDF window); a saved entry with no lines shows «Сначала добавьте работы и цены.» on the document,
    and ✏️ Изменить adds them (the page doesn't switch by itself; since 2026-12-14 📤 and ✍️ show anyway and their
    tap asks for the lines, below); on a narrow phone the four round buttons share the width.
- **2026-12-14: the calendar's list goes in date order; the chosen week is framed; a tap on a day brings it up.** The
  owner: "мне все еще с календарем не очень нравится логика нашего отображения… Путаешься из-за того, что даты идут
  не по порядку", then: "отображать записи по порядку… при выборе дня выделять, например, рамочкой неделю… и день
  отдельно подсвечивать… можно было бы скроллить… список к этому дню. Только вот у нас календарь же уходит за
  границу экрана во время скроллинга". Approved in pictures. It replaces the week-on-top list above.
  - The list: the month's days from the 1st, in their order; nothing moves when a day is chosen (`calendarList` in
    `lib/calendar-period.ts`).
  - The chosen day's week has an orange frame in the calendar and in the list («Неделя: 6–12 декабря»); inside it the
    chosen day is orange, with «●», on a light orange.
  - A tap on a day brings that day up in the list. While the list is scrolled, the weekdays and the chosen week's row
    stay on top, framed; a tap on a day there brings that day up. Another week: scroll back up to the month.
  - The calendar still opens at the top on today, with no scrolling. «Требует внимания», «Закрытые», «Проверить» and
    «＋ Новая запись» are as before.
  - Claude's choices (the owner may change them):
    - the chosen day shows even with nothing on it: «В этот день ничего нет.» (the list needs a day to come up to);
    - the week's first day brings up the frame with its title; another day comes up itself, and near the month's end
      the list stops where it can;
    - some empty room stays under the month's end, so even the last week can come up under the pinned row;
    - «Сегодня» at the top also brings today up;
    - a month swiped to that doesn't hold the chosen week has no frame: its whole month in order;
    - back from a task or Settings, the list is where it was;
    - a week over the new year reads «27 декабря – 2 января» (no years: they made the title two lines).
- **2026-12-14: one message window for every message.** The owner, with a screenshot of the payment request's list:
  "Использовать этот экран для отправки любого сообщения, документа и т.д. Добавить сверху окно ввода такое же по
  сути как в таске. С кнопкой структурировать и кнопку выбора языка. Т.е. в том числе и перед отправкой шаблона
  запроса оплаты можно сменить язык… или отредактировать готовый шаблон". Approved in pictures ("Da").
  - «Запросить оплату», «Напомнить» (in the task, in its red note and on the «Деньги» tab) and «Сообщение» open the
    same window from the bottom (`components/message-window.tsx`).
  - On top, the message. «Запросить оплату» and «Напомнить» put the ready text there, in the client's language;
    «Сообщение» starts empty. It can be changed by hand or by 🎤, as in the task.
  - «✨ Структурировать»: the AI tidies it as a message to the client (its language, the greeting and the sign-off
    stay; no list is made of it). «🌐 Перевести ▾»: the languages, the client's marked. The ready text is made again
    in the language picked, from the app's own words; the user's own text is translated by the AI. «Отменить» in the
    note brings the text back.
  - Below, as before: SMS · WhatsApp · Email · «Другое…» on a phone; Gmail · mail app · WhatsApp · copy on a
    computer.
  - One change in a familiar place: «Сообщение» opened SMS at once; now the window comes first (one tap more).
  - Next, promised: the same for «Отправить» of an estimate or invoice (the letter's text on top, the PDF with it).
  - Claude's choices (the owner may change them):
    - «Сообщение» on a client's page opens the window too: the same button works the same way;
    - closing asks «Закрыть, не отправив?» only when words the user wrote would be lost; the app's ready text closes
      at once;
    - «Другое…» cancelled in the phone's share window: the window stays, to pick another way;
    - the notes («Переведено: English · Отменить») show at the top of the screen, so they don't cover the ways;
    - one's own message by email has the business's name as its subject;
    - with no text yet, «Другое…» and «Скопировать текст» say «Сначала напишите сообщение.»; SMS and WhatsApp open
      with no text, as before;
    - the text box is at most a third of the screen and scrolls inside, so a small phone still shows the first way.
- **2026-12-14: no button is hidden or greyed out for something missing; the tap says what and takes it.** The
  owner: "вместо того, чтобы прятать кнопки, типа отправить инвойс… надо решение предлагать… окошко… у вас не
  заполнено описание и сумма, вы можете это заполнить здесь кратко, либо отредактировать документ… Не надо прятать
  никаких кнопок. Это ужасно, потому что я сам открыл и не знаю, что делать"; then "2 кнопки… ввести данные и
  отправить… А вторая отредактировать документы. Сразу перенаправление на экран на нужный". Approved in pictures
  ("Давай").
  - «📤 Отправить» and «✍️ Подпись» over the saved estimate and invoice show with no lines too; «📄 Отправить PDF»
    and «✍️ Подпись» in the sheet editor are never grey for it.
  - A tap with the job's words or its sum missing opens a window from the bottom (`components/fill-window.tsx`,
    `lib/fill-needs.ts`): what is missing («Не заполнено: описание и сумма», «Не заполнена сумма», «Не заполнены
    цены»), the fields for it, and two buttons:
    - the one tapped («📤 Отправить», «✍️ Подпись», «💵 Запросить оплату»): what is typed goes into the entry, and
      the button goes on;
    - «✏️ Изменить счёт / смету / задачу»: straight to the place to change it (the sheet editor, or the task's
      blocks at «Деньги»).
  - 📤 and ✍️ need the job's words and its sum; 💵 only the sum.
  - Claude's choices (the owner may change them):
    - a sheet whose lines have no prices asks a price for each (for one: «2 × цена за одну» under a line of 2); one
      price is enough, as a line may be free;
    - a field left empty or wrong turns red, and the window stays; «Отмена» closes it, as in every window;
    - 📤 and ✍️ save what was typed with the entry, as before (the PDF and the signature are made from the saved
      entry); 💵 saves it at once over the saved task, and in the blocks it waits for «Сохранить» like every field;
    - 💵 with no client works too: «Здравствуйте!» with no name, and the ways with no number («Другое…», «Скопировать
      текст»); before, it said «Сначала выберите клиента.»;
    - «Без оплаты» needs no sum for the PDF;
    - a sheet emptied by hand shows the task as its first line again when the PDF is made (before, it said «Сначала
      добавьте работы и цены.»).
- **2026-12-08: the core scenario** (the owner's words):
  - at the end of the day, "мне должны" in 2 taps; "мне заплатили" in 1 tap;
  - an invoice only sometimes;
  - a receipt photo makes an expense;
  - the client's address → the route in 1 tap;
  - the totals count by themselves;
  - gather the people who owe and remind them in 1 tap.
- **From before (still valid):**
  - The same Supabase project and keys.
  - Losing old test data is fine, but before old data is changed, it is exported to a spreadsheet and the owner says
    what to keep.
  - Every window is drawn in the app's own style (owner, 2026-11-22: "it should look as our app").

## Claude's choices in step 1 (the owner may change any)
- **The status menu:**
  - ⏳ Waiting for payment: the due day is today, with chips Today / In a week / Another day.
  - ✓ Paid: the day the money came, today unless changed. Paid needs an amount: without one, Save says "Write the
    amount, or choose “No charge”".
  - 🤝 No charge: a 4th item, offered while the amount is empty. Saved as paid with $0; the entry shows "No charge".
- **The yellow banner "The date passed. Were you there?"** shows when the day passed and the status is still
  Scheduled. Its buttons: Waiting / Paid / No charge (then Save).
- **Red "Late"** shows when the entry is waiting and the due day passed. It is counted each time, not stored.
- **The calendar's "To check: N"** counts late payments plus passed dates. A tap shows both lists.
- **Saving:**
  - "Save entry" saves and goes back. For a new entry it works once anything is filled in: a client, an address, a
    description, an amount, a time or a status.
  - ‹ Back with unsaved changes asks: Save / Don't save / Cancel.
  - Save waits while 🎤 is still recording or reading the words.
- **Waiting with $0:**
  - The amount field turns red.
  - On Money, the entry shows "Amount?" and "✏️ Add amount" instead of Remind.
- **Reminders:**
  - They go in the client's language (if not set, the documents' language, then English).
  - The text has no job description, because that is written in the master's language. The job is named by its day.
    (The payment request of 2026-12-14 has it, put into the client's language: see "«💵 Запросить оплату»".)
  - One client with several debts gets one message with the total and a list.
  - On a phone, Messages opens with the text ready (with no phone number, email; with neither, share or copy).
    Since 2026-12-13 a list first (see "«Напомнить» asks where to send").
  - On a computer, a choice: Gmail / my mail app / WhatsApp / copy.
- **"Remind everyone"** makes one message per client, in a window with ✓ Sent marks. Debts with $0 are left out.
  Removed on 2026-12-13: its window showed the same list again (see "«Мне должны» folds").
- **✓ Paid on Money** is marked at once, with Undo in the note at the bottom.
- **Expenses are not linked to clients.** The spec says only receipts added by hand are expenses; purchases for a
  client on an invoice are not.
- **The calendar's weekday names are short** ("Вс Пн Вт…"), not one letter: the Russian "В" was both Sunday and
  Tuesday.
- **The client's language chips** are on the client form ("Reminders go in this language").
- **Settings** has the app's language, the business info (the name is not required), the signature, and sign out.
- **The brand name** is "Блокнот мастера" in Russian and "Handyman's Notebook" in English, with a translation in each
  app language.

## Claude's choices in step 2 (the owner may change any)
- **One sheet for both tabs.** Estimate and Invoice show the same lines; only the PDF's title and number differ.
- **The blocks:** Services (my work), Purchases for the client (bought for the job, no tax: the store charged it),
  Goods (my items at my price: the sales tax is added).
- **No lines yet → the task is the first line** (what to do + the amount). It becomes the sheet's own line at the
  first change or the first PDF. Looking at the tab changes nothing.
- **With lines, the entry's amount is the sheet's total.** The Task tab shows it ("From the estimate / invoice lines").
- **The sales tax rate** shows in the Goods block once it has a line. A rate typed there is also the starting rate of
  the next entries (typed once, not every time).
- **Numbers:** the first PDF of each kind gives the entry its number (EST-0001, INV-0001) and the entry keeps it. The
  next number continues from the highest. The number can't be typed by hand yet (ask the owner if they want to
  continue their own numbering from another app).
- **The PDF's language:** the client's language, else the documents' language, else English. It shows on top of the
  sheet ("PDF language: English"). (Replaced 2026-12-14 by the owner's «🌐 Язык PDF» in the PDF window,
  English unless changed.)
- **"In my language"** shows what the client reads, translated back into the user's language: a real check of the
  translation, not just the user's own words. (Removed 2026-12-14: the PDF window has «🌐 Язык PDF».)
- **Translations are kept in each line.** Only new or changed lines go to the AI. When the AI can't translate, the PDF
  keeps the user's words and the window says so.
- **📄 Send PDF opens a preview first**, then "Send": on a phone, the phone's share window; on a computer, Gmail /
  Email / WhatsApp / Download, with a short letter in the client's language. Sending changes nothing in the entry
  (no statuses).
- **The client signs the estimate on the phone**, and the signature window is in the client's language. The estimate
  then shows "✓ Signed by …" (Remove). If the lines, the tax or the client change after that, saving removes the
  signature; the card warns before saving. The invoice has no client signature; the user's own signature (Settings)
  is printed on every PDF.
- **What the PDF prints:** the entry's day as the date. On the invoice: "Due" = the pay-by day when waiting, else
  "Due now"; a paid entry → "PAID on <day>". The job address only when it differs from the client's address.
- **No discount line** in the app for now (the server still knows it).

## Claude's choices in step 3 (the owner may change any)
- **🎤 on the sheet is a card on top of the sheet** ("Say the work and prices"), with the same round 🎤 as the Task
  tab. The words appear when the recording stops.
- **The lines are in the words and language spoken**, like typed lines. The PDF translates them into the client's
  language (step 2; since 2026-12-14, the language picked in «🌐 Язык PDF»), and "In my language" checked the
  translation (until 2026-12-14). The spec says the AI translates into the client's language: the client still gets
  their language, and the sheet never mixes two languages.
- **The AI's lines are added after the lines already on the sheet.** Nothing is replaced: the task's line stays (✕
  removes it if the voice already says the same work).
- **Prices said → straight onto the sheet**, with "Lines added: N · Undo".
- **Work said without a price → the list first** ("The AI understood it like this:"), with the AI's usual price
  range on each line, then "Insert with AI prices" or "Insert without prices". The AI's price is its low price plus
  16.36% of the range, to the dollar (the owner, 2026-12-10; it was the middle, rounded to $5).
- **The AI suggests prices for work only.** Purchases and goods said without a price stay empty (their price is on
  the receipt).
- **An AI price is grey on the sheet until the user types the price.** A note above the totals says "Grey prices are
  the AI's suggestion: check them". The grey mark is saved with the line; the PDF prints the price like any other.
- **The AI's questions show in the same list**, answered with one tap. Nothing is decided for the user:
  - an unclear word: the user's own words (chosen at first) or the AI's guess;
  - "is this purchase already in the whole price?": Extra (chosen at first) or Already included (that line is left
    out).
- **When the AI can't split the words**, it asks "Add as one line?" (into Services, without a price). When it finds
  no work, it says so and shows the words it heard.
- **Switching between the Task tab and the sheet opens the tab at its top** (it used to keep the other tab's scroll
  place). Estimate ↔ Invoice keeps the place: it is the same sheet.

## Claude's choices in "Fill in from…" (the owner may change any)
- **The button "Заполнить из… ▾"** (EN "Fill in from…") is at the top of the client screen, above the name. Its list:
  📇 Контакты телефона, 🖼 Фото или картинка (a business card, a screenshot, a paper), 📄 PDF-файл (an estimate, an
  invoice, a letter). The name says the form is filled in, so it can't be taken for an export.
- **Only the EMPTY name, phone, email and address get a value.** The picture screen offers only the empty ones and
  says "Уже заполнено: имя, телефон" for the rest. When all four are filled, the button says so: "to replace one,
  clear it first". After filling: "Заполнено: имя, телефон · Отменить" (Undo empties them again).
- **Phone contacts:** Android's Chrome opens the phone's own contact list (one contact is picked; the site never reads
  the whole book). The iPhone's browser can't open contacts (Apple's rule), so there it asks for a contact file:
  Contacts → the person → Share Contact → Save to Files. A file with several contacts asks "Какой контакт?". The
  code comes from the old app (`lib/vcard.ts`, `lib/contact-picker.ts`, `lib/contacts.ts`, `lib/pick-file.ts`).
- **The text is read on the phone itself** (Tesseract.js, a free text reader); the picture is never sent anywhere.
  The first time, the reader (about 4 MB) and its languages (2–3 MB each: English, plus the app's language) download
  from the jsDelivr CDN; the browser keeps them, so the next time takes a second or two. No server change.
- **The frames:** each line of text is a frame; a phone number or an email inside a line gets its own frame. The rows
  under the picture show what is tapped:
  - tapped text goes to the highlighted row: the name first, then the address (more lines are added to the address,
    in their order on the picture);
  - a phone number or an email goes to its own row by itself;
  - tapping a row highlights it, and the next tap goes there (e.g. a phone number the reader misread);
  - a frame tapped again is taken back; ✕ clears a row;
  - a label is dropped: "Cell: (561) 555-0177" → "(561) 555-0177", "Name: Ann" → "Ann".
- **The picture opens enlarged when its lines are close together** (a card, a paper), so a finger can tap one line;
  − / + change the size, and the picture moves with a finger.
- **A PDF:** its first page; ‹ 1 / 2 › opens the others (what is tapped on another page stays). A password-locked PDF
  says to open it, take a screenshot and choose "Фото или картинка". Files over 25 MB are not opened.
- **Cancel** stops the reading at once. If something is already tapped, it asks first ("Отменить изменения?").

## Claude's choices in the task blocks and "📎 Добавить" (the owner may change any)
- **The link between the clients comes from the tasks** (shown to the owner in a picture). The payer's history shows
  the task with "👤 Ivan Petrov", and Ivan's page shows the same task with "через United Port". Nothing to set up.
- **What is added is private:** it shows in the task only, never on the estimate, the invoice or their PDF.
- **The photos and PDFs are kept like the receipt photos**, in the server's file storage: each task has its own folder
  there, so this needs no new table and no SQL. Deleting the task deletes its files.
- **In the blocks the files wait for «Сохранить» too**, like every field of the task. A picked photo or PDF shows at
  once and goes up with Save; ✕ asks «Удалить эту фотографию?» and takes it off the screen, and Save removes it. Back
  without saving leaves the task as it was. (Since 2026-12-14, under a saved task's sheet a file goes up, or is
  deleted, at once: above.)
- **A new task can be saved with only a photo**, e.g. a photo of a work order, with the rest filled in later.
- **A photo goes up smaller:** a JPEG of at most 1800 px, like the receipt photos, so it is quicker over the phone. A
  PDF goes as it is. Up to 20 MB a file and 40 files a task.
- **A photo opens big on a black screen**, like the receipt photo; a PDF opens in a new tab.
- **The small pictures show the top left corner**, as in the approved picture: a work order shows its heading.
- **The client's card has no heading:** it is the top of all three tabs, as before.
- **Built in three steps** (`docs/PLAN.md`): the blocks first, then the photos and PDFs, then "Куда ехать".
