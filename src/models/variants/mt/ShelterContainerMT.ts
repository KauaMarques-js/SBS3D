/**
 * Variante MT / AT preservada (Container / Abrigo Técnico amplo).
 * Mantida pronta para reutilização quando ACTIVE_SITE_TIER for 'MT' ou 'AT'.
 */
export {
  SHELTER_ORIGIN,
  SHELTER_DIMS,
  buildGabineteAbrigo as buildShelterContainerMT,
} from '../../GabineteAbrigo';
export type { ShelterController } from '../../GabineteAbrigo';
