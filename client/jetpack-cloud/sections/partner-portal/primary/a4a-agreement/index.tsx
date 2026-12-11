import { localizeUrl } from '@automattic/i18n-utils';
import { useMutation } from '@tanstack/react-query';
import { Button, CheckboxControl } from '@wordpress/components';
import { Icon, check } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import Layout from 'calypso/jetpack-cloud/components/layout';
import LayoutBody from 'calypso/jetpack-cloud/components/layout/body';
import PartnerPortalSidebarNavigation from 'calypso/jetpack-cloud/sections/partner-portal/sidebar-navigation';
import wpcom from 'calypso/lib/wp';
import { useDispatch, useSelector } from 'calypso/state';
import { errorNotice } from 'calypso/state/notices/actions';
import { receivePartner } from 'calypso/state/partner-portal/partner/actions';
import { getCurrentPartner } from 'calypso/state/partner-portal/partner/selectors';

import './style.scss';

const A4A_AGREEMENT_URL = 'https://automattic.com/for-agencies/platform-agreement/';
const JETPACK_SUPPORT_URL = 'https://jetpack.com/contact-support/';

export default function A4AAgreement() {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const partner = useSelector( getCurrentPartner );
	const [ checked, setChecked ] = useState( false );

	const acceptance = useMutation( {
		mutationFn: () =>
			wpcom.req.post( {
				apiNamespace: 'wpcom/v2',
				path: '/jetpack-licensing/partner/a4a-agreement',
			} ),
		onSuccess: () => {
			if ( partner ) {
				dispatch( receivePartner( { ...partner, a4a_agreement_accepted: true } ) );
			}
		},
		onError: () => {
			dispatch(
				errorNotice( translate( 'We were unable to record your acceptance. Please try again.' ) )
			);
		},
	} );

	if ( ! partner ) {
		return null;
	}

	return (
		<Layout
			className="a4a-agreement"
			title={ translate( 'Move your account to Automattic for Agencies' ) }
			wide
			sidebarNavigation={ <PartnerPortalSidebarNavigation /> }
		>
			<LayoutBody>
				<div className="a4a-agreement__split">
					<section className="a4a-agreement__intro">
						<h1 className="a4a-agreement__title">
							{ translate( 'Move your account to Automattic for Agencies' ) }
						</h1>
						<p>
							{ translate(
								'We’re winding down Jetpack Manage and moving agencies to Automattic for Agencies, Automattic’s program for agencies. You can keep using and managing your current purchases there without interruption, and use the program’s other benefits if you want to.'
							) }
						</p>
						<p>
							{ translate(
								'Before we can move your account, you need to review and accept the Automattic for Agencies Platform Agreement. Its terms are different from the ones you agreed to when you signed up for Jetpack Manage.'
							) }
						</p>
						<p>
							{ translate(
								'If you don’t accept it, we can’t move your account. Your Jetpack Manage agreement will end on [date], and your Jetpack Manage licenses will end with it.'
							) }
						</p>
					</section>

					<section className="a4a-agreement__panel">
						<div className="a4a-agreement__panel-card">
							{ partner.a4a_agreement_accepted ? (
								<>
									<Icon className="a4a-agreement__check" icon={ check } size={ 48 } />
									<h2 className="a4a-agreement__panel-title">
										{ translate( 'You’ve accepted the agreement' ) }
									</h2>
									<p>
										{ translate(
											'We’ll move your account to Automattic for Agencies and email you when it’s done.'
										) }
									</p>
								</>
							) : (
								<>
									<h2 className="a4a-agreement__panel-title">
										{ translate( 'Review and accept the agreement' ) }
									</h2>
									<p>
										<a href={ A4A_AGREEMENT_URL } target="_blank" rel="noopener noreferrer">
											{ translate( 'Read the Automattic for Agencies Platform Agreement' ) }
										</a>
									</p>
									<CheckboxControl
										__nextHasNoMarginBottom
										checked={ checked }
										onChange={ setChecked }
										label={ translate(
											'I have read and agree to the Automattic for Agencies Platform Agreement.'
										) }
									/>
									<Button
										__next40pxDefaultSize
										variant="primary"
										onClick={ () => acceptance.mutate() }
										disabled={ ! checked || acceptance.isPending }
										isBusy={ acceptance.isPending }
									>
										{ translate( 'Accept agreement' ) }
									</Button>
								</>
							) }
							<p className="a4a-agreement__support">
								{ translate( 'Questions? {{a}}Contact Jetpack support{{/a}}', {
									components: {
										a: (
											<a
												href={ localizeUrl( JETPACK_SUPPORT_URL ) }
												target="_blank"
												rel="noopener noreferrer"
											/>
										),
									},
								} ) }
							</p>
						</div>
					</section>
				</div>
			</LayoutBody>
		</Layout>
	);
}
