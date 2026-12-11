import { Button, Card, FormLabel } from '@automattic/components';
import { useMutation } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import CardHeading from 'calypso/components/card-heading';
import FormInputCheckbox from 'calypso/components/forms/form-checkbox';
import Main from 'calypso/components/main';
import wpcom from 'calypso/lib/wp';
import { useDispatch, useSelector } from 'calypso/state';
import { errorNotice } from 'calypso/state/notices/actions';
import { receivePartner } from 'calypso/state/partner-portal/partner/actions';
import { getCurrentPartner } from 'calypso/state/partner-portal/partner/selectors';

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
		<Main>
			<CardHeading size={ 36 }>{ translate( 'Move to Automattic for Agencies' ) }</CardHeading>

			{ partner.a4a_agreement_accepted ? (
				<Card>
					<p>
						{ translate(
							"Thanks, you've accepted the Automattic for Agencies Platform Agreement. We'll move your account to Automattic for Agencies and email you when it's done."
						) }
					</p>
				</Card>
			) : (
				<Card>
					<p>
						{ translate(
							'Jetpack Manage is winding down, and we are moving partners to Automattic for Agencies. Before we can move your account, please review and accept the Automattic for Agencies Platform Agreement. It replaces your Jetpack Manage agreement.'
						) }
					</p>

					<FormLabel>
						<FormInputCheckbox
							checked={ checked }
							onChange={ ( event: React.ChangeEvent< HTMLInputElement > ) =>
								setChecked( event.target.checked )
							}
						/>
						<span>
							{ translate(
								'I have read and agree to the {{link}}Automattic for Agencies Platform Agreement{{/link}}.',
								{
									components: {
										link: (
											<a
												href="https://automattic.com/for-agencies/platform-agreement/"
												target="_blank"
												rel="noopener noreferrer"
											/>
										),
									},
								}
							) }
						</span>
					</FormLabel>

					<Button
						onClick={ () => acceptance.mutate() }
						disabled={ ! checked || acceptance.isPending }
						busy={ acceptance.isPending }
						primary
					>
						{ translate( 'Accept' ) }
					</Button>
				</Card>
			) }
		</Main>
	);
}
