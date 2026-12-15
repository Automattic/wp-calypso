import { createContext, useContext } from 'react';

type SiteStartersContextProps = {
	locale: string;
	category?: string;
	slug?: string;
};

export const SiteStartersContext = createContext< SiteStartersContextProps >( {
	locale: 'en',
} );

export const useSiteStartersContext = () => useContext( SiteStartersContext );
