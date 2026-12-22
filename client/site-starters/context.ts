import { createContext, useContext } from 'react';

type SiteStartersContextProps = {
	locale: string;
	category?: string;
	slug?: string;
	/**
	 * A search from the site header, which the gallery starts with.
	 */
	search?: string;
	/**
	 * The screenshot a starter's page opens on, counting from 1, as picked on its card.
	 */
	screenshot?: number;
};

export const SiteStartersContext = createContext< SiteStartersContextProps >( {
	locale: 'en',
} );

export const useSiteStartersContext = () => useContext( SiteStartersContext );
