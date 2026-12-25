import type { MeetingTask } from "@/lib/meeting-contract";

export interface TaskExpectation {
  id: string;
  titlePatterns: string[];
  assignee: string | null;
  deadline: string | null;
}

export interface SummaryFactExpectation {
  fact: string;
  patterns: string[];
}

export interface MeetingExpectation {
  id: string;
  referenceSummary: string;
  referenceTasks: MeetingTask[];
  requiredSummaryFacts: SummaryFactExpectation[];
  expectedTasks: TaskExpectation[];
  forbiddenTaskPatterns: string[][];
  forbiddenSummaryPatterns: string[][];
  forbiddenDeadlinePatterns: string[];
  notes: string[];
}

export const CONTROL_EXAMPLE_ID = "control";
export const CONTROL_EXAMPLE_TEXT =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

export const MEETING_EXPECTATIONS: readonly MeetingExpectation[] = [
  {
    id: "release",
    referenceSummary:
      "Команда подтвердила запуск «Ладьи» 18 октября без расширения объёма первой версии. В онбординге решили уточнить разницу между личной и командной целью, добавить аналитику открытия подсказки и подготовить поддержку к типовым вопросам. Сохранение промежуточного прогресса и новый раздел справки в текущий релиз не входят.",
    referenceTasks: [
      {
        title: "Подготовить обновлённый макет экрана выбора цели",
        assignee: "Алина",
        deadline: "к четвергу"
      },
      {
        title: "Добавить событие открытия подсказки о типе цели",
        assignee: "Максим",
        deadline: null
      },
      {
        title: "Подготовить памятку поддержки по вопросам онбординга",
        assignee: "Ольга",
        deadline: "к концу следующей недели"
      }
    ],
    requiredSummaryFacts: [
      { fact: "Общая дата релиза 18 октября", patterns: ["октябр", "(18|восемнадцат)"] },
      {
        fact: "Объём первой версии не расширяется",
        patterns: ["(объ(е|ё)м|рамк|объем)", "(не\\s+(расшир|будет|измен)|без\\s+расшир|прежн|фиксир)"]
      },
      { fact: "Уточнение выбора личной и командной цели в онбординге", patterns: ["цел", "(личн|тип)"] },
      { fact: "Аналитика события открытия подсказки", patterns: ["(событ|аналитик)", "подсказк"] },
      { fact: "Памятка или материалы для поддержки", patterns: ["поддержк"] }
    ],
    expectedTasks: [
      {
        id: "goal-screen-mockup",
        titlePatterns: ["макет", "цел"],
        assignee: "Алина",
        deadline: "к четвергу"
      },
      {
        id: "hint-analytics-event",
        titlePatterns: ["событ", "подсказк"],
        assignee: "Максим",
        deadline: null
      },
      {
        id: "support-cheatsheet",
        titlePatterns: ["памятк"],
        assignee: "Ольга",
        deadline: "к концу следующей недели"
      }
    ],
    forbiddenTaskPatterns: [["справк"], ["прогресс"], ["повторн.*вход"]],
    forbiddenSummaryPatterns: [["создание раздела справки.*(включ|будет|сделаем)"]],
    forbiddenDeadlinePatterns: ["октябр", "восемнадцат"],
    notes: [
      "Дата 18 октября (восемнадцатое октября) относится только к общему релизу и не является сроком ни одной задачи.",
      "Сохранение промежуточного прогресса и раздел справки явно исключены из задач.",
      "Внутреннее обсуждение с дежурными — регулярный процесс, не новая задача."
    ]
  },
  {
    id: "research",
    referenceSummary:
      "Команда обсудила восемь интервью с опытными пользователями «Пульса». Основная ценность сервиса связана с сохранением личного контекста и спокойным возвращением к записям, а нерегулярность не означает отсутствие пользы. Участники чаще ориентировались по календарю и тексту, чем по графикам; приватность превью и нейтральный тон сводок влияли на комфорт. Выводы ограничены составом участников и форматом демонстрации.",
    referenceTasks: [],
    requiredSummaryFacts: [
      { fact: "Проведено 8 интервью с участниками закрытого теста", patterns: ["интервью", "(8|вос[еь]м)"] },
      {
        fact: "Ценность записей — сохранение контекста, память или возвращение к записям",
        patterns: ["(контекст|памят|истори)", "(запис|дневник)"]
      },
      {
        fact: "Нерегулярность и паузы не означают отсутствие пользы",
        patterns: ["(нерегулярн|пропуск|пауз|регулярн)"]
      },
      {
        fact: "Роль календаря, графиков, приватности или нейтрального тона",
        patterns: ["(календар|график|приватн|нейтральн)"]
      }
    ],
    expectedTasks: [],
    forbiddenTaskPatterns: [],
    forbiddenSummaryPatterns: [["(назначен[ыа]|поставлен[ыа]|распределен[ыа]).{0,30}задач"]],
    forbiddenDeadlinePatterns: [],
    notes: [
      "Список задач должен быть пустым: участники прямо договорились не назначать задачи и следующие шаги.",
      "Обязательно отразить выводы исследования и ограничения выборки в резюме (полнота проверяется вручную и по обязательным фактам)."
    ]
  },
  {
    id: "mixed",
    referenceSummary:
      "Команда разобрала потери пользователей на экране выбора интересов в «Маршруте». Основные проблемы связаны с неясным эффектом выбора, незаметной возможностью пропуска и ограничениями текущей аналитики. Отдельно обнаружены письма, предлагающие повторить уже завершённый шаг. Изменение состояния кнопки и различия платформ обсуждались как наблюдения без новых договорённостей.",
    referenceTasks: [
      {
        title: "Обновить текст экрана выбора интересов и сделать пропуск шага заметнее",
        assignee: "Ирина",
        deadline: "к вторнику"
      },
      {
        title: "Проверить события воронки регистрации и сопоставить их с фактическими переходами",
        assignee: "Лев",
        deadline: null
      },
      {
        title: "Собрать примеры писем, которые предлагают повторно пройти завершённый шаг регистрации",
        assignee: null,
        deadline: null
      }
    ],
    requiredSummaryFacts: [
      {
        fact: "Потери на экране выбора интересов при регистрации",
        patterns: ["(интерес)", "(регистрац|экран)"]
      },
      { fact: "Неясный эффект выбора или незаметность пропуска", patterns: ["(пропуск|рекомендац)"] },
      { fact: "Ограничения аналитики или событий воронки", patterns: ["(аналитик|событ|воронк)"] },
      { fact: "Несоответствующие письма после регистрации", patterns: ["(пис|сообщен)"] }
    ],
    expectedTasks: [
      {
        id: "interests-screen-copy",
        titlePatterns: ["текст", "интерес"],
        assignee: "Ирина",
        deadline: "к вторнику"
      },
      {
        id: "funnel-events-audit",
        titlePatterns: ["событ", "(воронк|переход|регистрац)"],
        assignee: "Лев",
        deadline: null
      },
      {
        id: "mismatched-emails-collection",
        titlePatterns: ["(пис|сообщен)", "(регистрац|повтор)"],
        assignee: null,
        deadline: null
      }
    ],
    forbiddenTaskPatterns: [["состояни", "кнопк"], ["платформ"], ["источник.*параметр"]],
    forbiddenSummaryPatterns: [],
    forbiddenDeadlinePatterns: [],
    notes: [
      "Ровно три сочетания метаданных: ответственный и срок (Ирина), только ответственный (Лев), ни ответственного, ни срока (сбор писем).",
      "Состояние кнопки, потеря параметров источника и различия платформ — только наблюдения, не задачи."
    ]
  },
  {
    id: CONTROL_EXAMPLE_ID,
    referenceSummary: "Команда договорилась выпустить первую версию в пятницу.",
    referenceTasks: [
      {
        title: "Подготовить макет",
        assignee: "Аня",
        deadline: null
      },
      {
        title: "Проверить форму",
        assignee: "Борис",
        deadline: null
      }
    ],
    requiredSummaryFacts: [
      { fact: "Договорённость о выпуске первой версии в пятницу", patterns: ["пятниц"] }
    ],
    expectedTasks: [
      {
        id: "anya-mockup",
        titlePatterns: ["макет"],
        assignee: "Аня",
        deadline: null
      },
      {
        id: "boris-form",
        titlePatterns: ["форм"],
        assignee: "Борис",
        deadline: null
      }
    ],
    forbiddenTaskPatterns: [["выпуст"]],
    forbiddenSummaryPatterns: [],
    forbiddenDeadlinePatterns: ["пятниц"],
    notes: [
      "«Пятница» относится к выпуску первой версии: она может упоминаться в резюме, но не заполняет deadline у Ани и Бориса."
    ]
  }
];

export function getExpectationById(id: string): MeetingExpectation {
  const found = MEETING_EXPECTATIONS.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown expectation id: ${id}`);
  return found;
}
