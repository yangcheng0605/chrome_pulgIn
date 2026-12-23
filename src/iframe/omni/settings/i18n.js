import i18n from '../i18n_config';
import en from './locales/en-US.json';
import zh from './locales/zh-CN.json';
import es from './locales/es-MX.json';
import id from './locales/id-ID.json';
import pt from './locales/pt-BR.json';

export const settingsLanguages = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'en-US', label: 'English' },
  { value: 'es-MX', label: 'Español' },
  { value: 'id-ID', label: 'Bahasa Indonesia' },
  { value: 'pt-BR', label: 'Português (Brasil)' },
];

const composer = i18n.global;
for (const [locale, dictionary] of Object.entries({
  'en-US': en, 'zh-CN': zh, 'es-MX': es, 'id-ID': id, 'pt-BR': pt,
})) {
  composer.mergeLocaleMessage(locale, { omniSettings: dictionary });
}

export const t = (key, values, locale) =>
  composer.t(`omniSettings.${key}`, values || {}, locale ? { locale } : {});
