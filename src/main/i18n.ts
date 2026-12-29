import { app, ipcMain } from 'electron'

/**
 * Main-process localisation: a tiny dictionary for strings only the main process shows (window titles, native
 * dialog titles). Dialog *filters* are translated by the renderer. The renderer reports its language through
 * `window.brushwork.setLanguage()` (IPC `i18n:set`); before that / when unknown we use the OS locale.
 * `BW_LANG=ru|en` forces a language.
 */
export type Lang = 'en' | 'ru'

const DICT: Record<Lang, Record<string, string>> = {
  en: {
    'window.title': 'Layn',
    'window.projector': 'Layn - projected canvas',
    'dialog.save': 'Save',
    'dialog.open': 'Open',
    'dialog.pickFolder': 'Choose a folder',
    'dialog.allFiles': 'All files',
    'crash.recovered': 'Layn recovered from an unexpected problem. Your last artwork was reopened from the autosave.',
    'crash.recoveredGpu': 'The graphics driver reset. Layn reloaded and reopened your last artwork from the autosave.',
    'crash.loopTitle': 'Layn keeps crashing',
    'crash.loopBody': 'The window stopped several times in a row, so it was not restarted again. Your artworks are kept in the gallery (autosave). Close Layn and start it again; if it keeps happening, lower the memory limits in the preferences or update your graphics driver.'
  },
  ru: {
    'window.title': 'Layn',
    'window.projector': 'Layn - проекция холста',
    'dialog.save': 'Сохранить',
    'dialog.open': 'Открыть',
    'dialog.pickFolder': 'Выберите папку',
    'dialog.allFiles': 'Все файлы',
    'crash.recovered': 'Layn восстановился после непредвиденного сбоя. Последний рисунок открыт заново из автосохранения.',
    'crash.recoveredGpu': 'Драйвер видеокарты был сброшен. Layn перезагрузился и открыл последний рисунок из автосохранения.',
    'crash.loopTitle': 'Layn постоянно аварийно завершается',
    'crash.loopBody': 'Окно несколько раз подряд остановилось, поэтому автоматический перезапуск отключён. Ваши рисунки сохранены в галерее (автосохранение). Закройте Layn и запустите снова; если это повторяется, уменьшите лимиты памяти в настройках или обновите драйвер видеокарты.'
  }
}

const norm = (s: string | undefined | null): Lang | null => (!s ? null : s.toLowerCase().startsWith('ru') ? 'ru' : s.toLowerCase().startsWith('en') ? 'en' : null)

/** Language forced by the environment (BW_LANG). */
export function forcedLang(): Lang | null {
  return norm(process.env.BW_LANG)
}

let current: Lang | null = null

export const getLang = (): Lang => forcedLang() ?? current ?? norm(app.getLocale()) ?? 'en'
/** Translate a main-process key. */
export const mt = (key: string): string => DICT[getLang()][key] ?? DICT.en[key] ?? key

export function registerI18nIpc(): void {
  ipcMain.handle('i18n:set', (_e, lang: string) => {
    current = norm(lang)
  })
}
