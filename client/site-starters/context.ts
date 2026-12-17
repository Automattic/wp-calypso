import { createContext, useContext } from 'react';

type SiteStartersContextProps = {
	locale: string;
	category?: string;
	slug?: string;
	/**
	 * A search from the site header, which the gallery starts with.
	 */
	search?: string;
};

export const SiteStartersContext = createContext< SiteStartersContextProps >( {
	locale: 'en',
} );

export const useSiteStartersContext = () => useContext( SiteStartersContext );
