import { TabPanel } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { Suspense } from 'react';
import { DevicesSettings } from '../device-settings';
import { EmailSettings } from '../email-settings';
import { Loading } from '../notifications-sites-loading';
import { WebSettings } from '../web-settings';
import './style.scss';

interface SiteSettingsProps {
	className?: string;
	siteId: number;
}

export const SiteSettings = ( { className, siteId }: SiteSettingsProps ) => {
	return (
		<div className={ clsx( 'site-settings', className ) }>
			<Suspense fallback={ <Loading style={ { minHeight: '500px' } } /> }>
				<TabPanel
					tabs={ [
						{
							name: 'web',
							title: __( 'Web' ),
						},
						{
							name: 'email',
							title: __( 'Email' ),
						},
						{
							name: 'devices',
							title: __( 'Devices' ),
						},
					] }
				>
					{ ( tab ) => {
						switch ( tab.name ) {
							case 'web':
								return <WebSettings siteId={ siteId } />;
							case 'email':
								return <EmailSettings siteId={ siteId } />;
							case 'devices':
								return <DevicesSettings siteId={ siteId } />;
						}
					} }
				</TabPanel>
			</Suspense>
		</div>
	);
};
