import { Injectable, PLATFORM_ID, inject, signal, computed } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  ar_EG,
  da_DK,
  de_DE,
  en_GB,
  en_US,
  fr_BE,
  hi_IN,
  nl_NL,
  NzI18nService,
} from 'ng-zorro-antd/i18n';

/**
 * Unique identifier for each country-language entry in the dropdown.
 * Separate from Google Translate `code` so multiple countries sharing the same
 * language (e.g., USA & UK for 'en', UAE & Saudi Arabia for 'ar') remain distinct.
 */
export type SupportedLanguageId =
  | 'en-US'
  | 'hi-IN'
  | 'gu-IN'
  | 'en-GB'
  | 'af-ZA'
  | 'de-DE'
  | 'ar-AE'
  | 'fr-BE'
  | 'nl-NL'
  | 'da-DK'
  | 'ar-SA'
  | 'sw-KE';

/**
 * ISO 639-1 language codes passed to Google Translate Element.
 */
export type GoogleTranslateLanguageCode =
  | 'en'
  | 'hi'
  | 'gu'
  | 'af'
  | 'de'
  | 'ar'
  | 'fr'
  | 'nl'
  | 'da';

// Note: Swahili ('sw') is also included in Google Translate codes.
export type SupportedGoogleCode = GoogleTranslateLanguageCode | 'sw';

/**
 * Supported country flag identifiers rendered in the language dropdown.
 * Add a matching SVG case in `public-header.html` when introducing a new country flag.
 */
export type LanguageFlagCode =
  | 'us'
  | 'in'
  | 'gb'
  | 'za'
  | 'de'
  | 'ae'
  | 'be'
  | 'nl'
  | 'dk'
  | 'sa'
  | 'ke';

/**
 * Metadata describing each selectable language option in the header dropdown.
 */
export interface LanguageOption {
  /** Unique option identifier (persisted in sessionStorage). */
  id: SupportedLanguageId;
  /** ISO 639-1 language code used by Google Translate (e.g. 'en', 'hi', 'de', 'ar'). */
  code: SupportedGoogleCode;
  /** Display name of the language (e.g. 'English', 'Hindi', 'German'). */
  label: string;
  /** Country name shown alongside the language (e.g. 'USA', 'United Kingdom', 'Germany'). */
  country: string;
  /** Short code displayed in the dropdown trigger and list (e.g. 'EN', 'UK', 'DE', 'AR'). */
  shortCode: string;
  /** Flag identifier mapped to the inline country flag SVG. */
  flag: LanguageFlagCode;
}

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement?: {
          new (
            options: {
              pageLanguage: string;
              includedLanguages: string;
              autoDisplay?: boolean;
              layout?: number;
            },
            elementId: string,
          ): unknown;
          InlineLayout?: {
            SIMPLE: number;
          };
        };
      };
    };
  }
}

/**
 * LocalizationService — Free client-side translation powered by Google Translate Element.
 *
 * Key behavior:
 * 1. Default language is English ('en-US'). Source templates are already in English,
 *    so when English ('en-US' or 'en-GB') is active, NO Google Translate script or API
 *    call is executed.
 * 2. When a non-English language is selected, the free Google Translate widget script is
 *    loaded lazily once and translates the DOM.
 * 3. When the user switches from any translated language back to English ('en-US' or 'en-GB'),
 *    translation cookies are cleared and the page performs a hard refresh so the original
 *    English page renders cleanly without re-translating.
 * 4. Selected language is persisted in `sessionStorage` so it stays active across all
 *    pages and login redirects, and resets to default English ('en-US') when the tab or
 *    browser is closed.
 *
 * How to add another language later:
 * 1. Add its unique ID to `SupportedLanguageId`, its ISO code to `SupportedGoogleCode`,
 *    and its flag key to `LanguageFlagCode` (with a matching SVG in `public-header.html`).
 * 2. Append an entry to `supportedLanguages` below.
 * 3. Include its ISO code in `GOOGLE_INCLUDED_LANGUAGES`.
 */
@Injectable({ providedIn: 'root' })
export class LocalizationService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly nzI18n = inject(NzI18nService);

  /** Default option ID on fresh browser session. */
  private readonly DEFAULT_LANGUAGE_ID: SupportedLanguageId = 'en-US';

  /** Source language of the Angular templates (never translated via Google Translate). */
  private readonly SOURCE_LANGUAGE: SupportedGoogleCode = 'en';

  /**
   * Stored in sessionStorage (NOT localStorage) so language survives SPA navigation,
   * login redirects, and in-tab refreshes, but resets to English when tab/browser closes.
   */
  private readonly SESSION_STORAGE_KEY = 'DH_ACTIVE_LANGUAGE';

  /** DOM container ID rendered in app.html for the hidden Google Translate widget. */
  private readonly WIDGET_CONTAINER_ID = 'google_translate_element';

  /** Script element ID used to prevent duplicate Google Translate script injections. */
  private readonly SCRIPT_ELEMENT_ID = 'google-translate-element-script';

  /** Comma-separated target languages passed to Google Translate Element (excludes 'en'). */
  private readonly GOOGLE_INCLUDED_LANGUAGES = 'hi,gu,af,de,ar,fr,nl,da,sw';

  /**
   * Master list of country languages rendered in the UI dropdown.
   * Update this array to add, remove, or reorder supported languages.
   */
  readonly supportedLanguages: readonly LanguageOption[] = [
    {
      id: 'en-US',
      code: 'en',
      label: 'English',
      country: 'USA',
      shortCode: 'EN',
      flag: 'us',
    },
    {
      id: 'hi-IN',
      code: 'hi',
      label: 'Hindi',
      country: 'India',
      shortCode: 'HI',
      flag: 'in',
    },
    {
      id: 'gu-IN',
      code: 'gu',
      label: 'Gujarati',
      country: 'India',
      shortCode: 'GU',
      flag: 'in',
    },
    {
      id: 'en-GB',
      code: 'en',
      label: 'English',
      country: 'United Kingdom',
      shortCode: 'UK',
      flag: 'gb',
    },
    {
      id: 'af-ZA',
      code: 'af',
      label: 'Afrikaans',
      country: 'South Africa',
      shortCode: 'AF',
      flag: 'za',
    },
    {
      id: 'de-DE',
      code: 'de',
      label: 'German',
      country: 'Germany',
      shortCode: 'DE',
      flag: 'de',
    },
    {
      id: 'ar-AE',
      code: 'ar',
      label: 'Arabic',
      country: 'United Arab Emirates',
      shortCode: 'AR',
      flag: 'ae',
    },
    {
      id: 'fr-BE',
      code: 'fr',
      label: 'French',
      country: 'Belgium',
      shortCode: 'FR',
      flag: 'be',
    },
    {
      id: 'nl-NL',
      code: 'nl',
      label: 'Dutch',
      country: 'Netherlands',
      shortCode: 'NL',
      flag: 'nl',
    },
    {
      id: 'da-DK',
      code: 'da',
      label: 'Danish',
      country: 'Denmark',
      shortCode: 'DA',
      flag: 'dk',
    },
    {
      id: 'ar-SA',
      code: 'ar',
      label: 'Arabic',
      country: 'Saudi Arabia',
      shortCode: 'AR',
      flag: 'sa',
    },
    {
      id: 'sw-KE',
      code: 'sw',
      label: 'Swahili',
      country: 'Kenya',
      shortCode: 'SW',
      flag: 'ke',
    },
  ];

  /** Reactive signal holding the currently active country-language ID. */
  readonly currentLanguageId = signal<SupportedLanguageId>(this.DEFAULT_LANGUAGE_ID);

  /** Computed metadata for the currently selected country-language option. */
  readonly currentLanguage = computed<LanguageOption>(() => {
    const id = this.currentLanguageId();
    return this.supportedLanguages.find((lang) => lang.id === id) ?? this.supportedLanguages[0];
  });

  private scriptLoadPromise: Promise<void> | null = null;
  private isWidgetInitialized = false;
  private isInitialized = false;

  /**
   * Initializes localization state on application startup.
   * Safe to call multiple times; executes only once per app boot.
   *
   * - If no non-English language is stored in `sessionStorage`, keeps English active,
   *   clears any leftover `googtrans` cookies, and skips loading Google Translate.
   * - If a non-English language is stored in `sessionStorage`, sets `googtrans` and
   *   lazily loads Google Translate so all routes stay translated during the session.
   */
  initialize(): void {
    if (this.isInitialized || !isPlatformBrowser(this.platformId)) {
      return;
    }
    this.isInitialized = true;

    const savedOption = this.readSessionLanguage();
    if (!savedOption || savedOption.code === this.SOURCE_LANGUAGE) {
      // Fresh browser/tab session or English active: do NOT call Google Translate API.
      const englishId = savedOption?.id ?? this.DEFAULT_LANGUAGE_ID;
      this.currentLanguageId.set(englishId);
      this.clearGoogleTranslateCookies();
      this.syncNzLocale(englishId);
      return;
    }

    // Active non-English session (e.g., after login redirect or in-tab reload).
    this.currentLanguageId.set(savedOption.id);
    this.syncNzLocale(savedOption.id);
    this.setGoogleTranslateCookie(savedOption.code);
    void this.ensureGoogleTranslateReady().then(() => {
      this.applyGoogleTranslateLanguage(savedOption.code);
    });
  }

  /**
   * Switches the application language and persists the choice for the current browser session.
   *
   * - If clicking the already active entry: no-op.
   * - If switching between English variants ('en-US' <-> 'en-GB') while already on English:
   *   updates active flag/ID with zero reload and zero Google Translate call.
   * - If switching from any translated language back to English ('en-US' or 'en-GB'):
   *   updates session state, clears Google Translate cookies, and hard-reloads the page
   *   so native English DOM text renders cleanly.
   * - If switching to a non-English language: lazily loads Google Translate and translates.
   */
  async setLanguage(languageIdOrCode: SupportedLanguageId | SupportedGoogleCode): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const target = this.resolveOption(languageIdOrCode);
    if (!target || target.id === this.currentLanguageId()) {
      return;
    }

    const previous = this.currentLanguage();

    if (target.code === this.SOURCE_LANGUAGE) {
      this.clearGoogleTranslateCookies();
      this.currentLanguageId.set(target.id);
      this.syncNzLocale(target.id);

      if (target.id === this.DEFAULT_LANGUAGE_ID) {
        this.clearSessionLanguage();
      } else {
        this.writeSessionLanguage(target.id);
      }

      // Only hard-refresh if coming from a non-English translated DOM.
      if (previous.code !== this.SOURCE_LANGUAGE) {
        window.location.reload();
      }
      return;
    }

    // Persist non-English choice for the current browser/tab session.
    this.currentLanguageId.set(target.id);
    this.syncNzLocale(target.id);
    this.writeSessionLanguage(target.id);
    this.setGoogleTranslateCookie(target.code);

    // If switching between two countries sharing the same non-English language (e.g. AR UAE <-> AR Saudi),
    // DOM translation is already in that language.
    if (previous.code === target.code) {
      return;
    }

    try {
      await this.ensureGoogleTranslateReady();
      this.applyGoogleTranslateLanguage(target.code);
    } catch (error) {
      console.error('[LocalizationService] Failed to load Google Translate widget:', error);
    }
  }

  private resolveOption(
    idOrCode: SupportedLanguageId | SupportedGoogleCode,
  ): LanguageOption | undefined {
    return (
      this.supportedLanguages.find((lang) => lang.id === idOrCode) ??
      this.supportedLanguages.find((lang) => lang.code === idOrCode)
    );
  }

  /**
   * Lazily injects Google Translate's free Element script and initializes the hidden widget.
   * Never invoked when English is active.
   */
  private ensureGoogleTranslateReady(): Promise<void> {
    if (this.isWidgetInitialized && this.getComboElement()) {
      return Promise.resolve();
    }

    if (this.scriptLoadPromise) {
      return this.scriptLoadPromise;
    }

    this.scriptLoadPromise = new Promise<void>((resolve, reject) => {
      window.googleTranslateElementInit = () => {
        try {
          const TranslateElement = window.google?.translate?.TranslateElement;
          const container = document.getElementById(this.WIDGET_CONTAINER_ID);

          if (TranslateElement && container && !this.isWidgetInitialized) {
            new TranslateElement(
              {
                pageLanguage: this.SOURCE_LANGUAGE,
                includedLanguages: this.GOOGLE_INCLUDED_LANGUAGES,
                autoDisplay: false,
              },
              this.WIDGET_CONTAINER_ID,
            );
            this.isWidgetInitialized = true;
          }

          this.waitForComboElement().then(resolve);
        } catch (err) {
          reject(err);
        }
      };

      // If Google Translate global already exists, initialize directly.
      if (window.google?.translate?.TranslateElement) {
        window.googleTranslateElementInit();
        return;
      }

      const existingScript = document.getElementById(this.SCRIPT_ELEMENT_ID);
      if (existingScript) {
        return;
      }

      const script = document.createElement('script');
      script.id = this.SCRIPT_ELEMENT_ID;
      script.type = 'text/javascript';
      script.async = true;
      script.defer = true;
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.onerror = (err) => {
        this.scriptLoadPromise = null;
        reject(err);
      };

      document.head.appendChild(script);
    });

    return this.scriptLoadPromise;
  }

  /**
   * Waits briefly for Google Translate to mount the `.goog-te-combo` `<select>` element.
   */
  private waitForComboElement(maxAttempts = 30, intervalMs = 100): Promise<void> {
    return new Promise((resolve) => {
      let attempts = 0;
      const check = () => {
        if (this.getComboElement() || attempts >= maxAttempts) {
          resolve();
          return;
        }
        attempts++;
        setTimeout(check, intervalMs);
      };
      check();
    });
  }

  /**
   * Programmatically drives Google Translate's hidden `<select class="goog-te-combo">`.
   */
  private applyGoogleTranslateLanguage(languageCode: SupportedGoogleCode): void {
    if (languageCode === this.SOURCE_LANGUAGE) {
      return;
    }

    const combo = this.getComboElement();
    if (!combo) {
      return;
    }

    if (combo.value === languageCode) {
      return;
    }

    combo.value = languageCode;
    combo.dispatchEvent(new Event('change', { bubbles: true }));
  }

  private getComboElement(): HTMLSelectElement | null {
    return document.querySelector<HTMLSelectElement>(`#${this.WIDGET_CONTAINER_ID} .goog-te-combo`);
  }

  /**
   * Syncs NG-ZORRO's built-in component locale (date pickers, modals, pagination, etc.).
   */
  private syncNzLocale(languageId: SupportedLanguageId): void {
    switch (languageId) {
      case 'en-GB':
        this.nzI18n.setLocale(en_GB);
        break;
      case 'hi-IN':
        this.nzI18n.setLocale(hi_IN);
        break;
      case 'de-DE':
        this.nzI18n.setLocale(de_DE);
        break;
      case 'ar-AE':
      case 'ar-SA':
        this.nzI18n.setLocale(ar_EG);
        break;
      case 'fr-BE':
        this.nzI18n.setLocale(fr_BE);
        break;
      case 'nl-NL':
        this.nzI18n.setLocale(nl_NL);
        break;
      case 'da-DK':
        this.nzI18n.setLocale(da_DK);
        break;
      case 'en-US':
      default:
        this.nzI18n.setLocale(en_US);
        break;
    }
  }

  private readSessionLanguage(): LanguageOption | null {
    try {
      const value = sessionStorage.getItem(this.SESSION_STORAGE_KEY);
      if (!value) {
        return null;
      }
      return this.supportedLanguages.find((lang) => lang.id === value) ?? null;
    } catch {
      return null;
    }
  }

  private writeSessionLanguage(languageId: SupportedLanguageId): void {
    try {
      sessionStorage.setItem(this.SESSION_STORAGE_KEY, languageId);
    } catch {
      // Ignore storage quota/privacy errors
    }
  }

  private clearSessionLanguage(): void {
    try {
      sessionStorage.removeItem(this.SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Sets the `googtrans` session cookie (without Max-Age/Expires) so Google Translate
   * applies the selected language seamlessly across route transitions and reloads.
   */
  private setGoogleTranslateCookie(languageCode: SupportedGoogleCode): void {
    const cookieValue = `/${this.SOURCE_LANGUAGE}/${languageCode}`;
    document.cookie = `googtrans=${cookieValue}; path=/; SameSite=Lax`;

    const hostname = window.location.hostname;
    if (hostname && hostname !== 'localhost') {
      document.cookie = `googtrans=${cookieValue}; path=/; domain=.${hostname}; SameSite=Lax`;
    }
  }

  /**
   * Expires `googtrans` cookies across current path, host, and parent domain so English
   * loads natively after reload without triggering translation.
   */
  private clearGoogleTranslateCookies(): void {
    const expiredRoot = 'expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    const expiredBare = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = `googtrans=; ${expiredBare}`;
    document.cookie = `googtrans=; ${expiredRoot}`;

    const hostname = window.location.hostname;
    if (hostname && hostname !== 'localhost') {
      document.cookie = `googtrans=; ${expiredRoot}; domain=${hostname}`;
      document.cookie = `googtrans=; ${expiredRoot}; domain=.${hostname}`;
    }
  }
}
