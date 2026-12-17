import { userSettingsMutation, userSettingsQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { getLanguage, isDefaultLocale, isTranslatedIncompletely } from '@automattic/i18n-utils';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Notice, Button, CheckboxControl } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Combobox, Field as UIField, Link, Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import {
	languagesAsOptions,
	shouldDisplayCommunityTranslator,
	getLocaleVariantOrLanguage,
	CalypsoLanguage,
	type LanguageOption,
} from '../../../../../account/language/utils/languages';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { NavigationBlocker } from '../../../../../app/navigation-blocker';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../../components/card';
import FlashMessage, { reloadWithFlashMessage } from '../../../../../components/flash-message';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import type { UserSettings } from '@automattic/api-core';
import type { Field, Form } from '@wordpress/dataviews';

export default function PreferencesLanguageScreen() {
	const { data: serverData } = useQuery( {
		...userSettingsQuery(),
		meta: { persist: false },
	} );
	const [ formData, setFormData ] = useState< Partial< UserSettings > | undefined >();
	const mutation = useMutation(
		withSnackbar( userSettingsMutation(), { error: { source: 'server' } } )
	);
	const router = useRouter();

	/**
	 * When we save the language, in case we're using a locale_variant (a language without an official locale)
	 * the API will return the parent language (example: es-cl will return 'es' in the 'language' field)
	 * as such, we're overriding the language with the locale_variant, if present, this saves us from checking the data and allows us to
	 * trust that the 'language' field contains a locale from the languages.
	 */
	if ( serverData?.locale_variant ) {
		serverData.language = serverData.locale_variant;
	}
	const data = useMemo(
		() => ( serverData ? { ...serverData, ...formData } : undefined ),
		[ serverData, formData ]
	);

	if ( ! data ) {
		return null;
	}
	// We need the CalypsoLanguage to show the % of translated content in the use_fallback_for_incomplete_languages
	const selectedLanguage: CalypsoLanguage | undefined = data.language
		? ( getLanguage( data.language ) as CalypsoLanguage )
		: undefined;

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		if ( ! formData ) {
			return;
		}
		const mutationData = formData;
		mutation.mutate( mutationData, {
			onSuccess: () => {
				router.history.destroy(); // Ignore any navigation blocker
				reloadWithFlashMessage( 'language' );
			},
			onError: () => {
				// Prepend previous attempted data back into local edits
				setFormData( ( current ) => ( { ...mutationData, ...current } ) );
			},
		} );
	};

	const isDefaultLanguageSelected = !! data.language && isDefaultLocale( data.language );
	const showIncompleteLocaleControl =
		! isDefaultLanguageSelected && !! data.language && isTranslatedIncompletely( data.language );
	const isSaving = mutation.isPending;

	const isDirty =
		!! formData &&
		!! serverData &&
		Object.entries( formData ).some( ( [ key, value ] ) => {
			return serverData[ key as keyof UserSettings ] !== value;
		} );

	const hasValidLanguage = !! data?.language;
	const canSubmit = ! isSaving && isDirty && hasValidLanguage;
	const languageForm: Form = {
		layout: {
			type: 'regular' as const,
			labelPosition: 'top' as const,
		},
		fields: [
			{
				id: 'interfaceLanguage',
				children: [
					'language',
					'use_fallback_for_incomplete_languages',
					'enable_translator',
					'i18n_empathy_mode',
				],
			},
		],
	};

	const languageFields: Field< UserSettings >[] = [
		{
			id: 'language',
			label: __( 'Interface language' ),
			type: 'text',
			Edit: ( { field, data: fieldData, onChange } ) => {
				const locale = fieldData?.language;
				const lang =
					locale && shouldDisplayCommunityTranslator( locale )
						? getLocaleVariantOrLanguage( locale )
						: undefined;

				const helpText = lang
					? createInterpolateElement(
							sprintf(
								/* translators: %s: selected interface language */
								__(
									'Thanks to all our <externalLink>community members who helped translate to %s</externalLink>'
								),
								lang.name
							),
							{
								externalLink: (
									<Link
										openInNewTab
										href={ `https://translate.wordpress.com/translators/?contributor_locale=${ lang.langSlug }` }
										children={ null }
									/>
								),
							}
						)
					: undefined;

				return (
					<UIField.Root>
						<UIField.Label>{ field.label }</UIField.Label>
						<Combobox.Root
							items={ languagesAsOptions }
							value={ languagesAsOptions.find( ( option ) => option.value === locale ) ?? null }
							onValueChange={ ( option ) => {
								if ( option ) {
									onChange( { [ field.id ]: option.value } );
								}
							} }
							autoHighlight
						>
							<Combobox.InputGroup>
								<Combobox.Input
									placeholder={ __( 'Select a language' ) }
									onFocus={ ( event ) => event.currentTarget.select() }
								/>
							</Combobox.InputGroup>
							<Combobox.Popup>
								<Combobox.Empty>{ __( 'No results found.' ) }</Combobox.Empty>
								<Combobox.List>
									<Combobox.ListBody>
										<Combobox.Collection>
											{ ( option: LanguageOption ) => (
												<Combobox.Item key={ option.value } value={ option }>
													<Combobox.ItemLabel>{ option.label }</Combobox.ItemLabel>
												</Combobox.Item>
											) }
										</Combobox.Collection>
									</Combobox.ListBody>
								</Combobox.List>
							</Combobox.Popup>
						</Combobox.Root>
						{ helpText && <UIField.Details>{ helpText }</UIField.Details> }
					</UIField.Root>
				);
			},
		},
		{
			id: 'use_fallback_for_incomplete_languages',
			label: __( 'Display interface in English' ),
			description:
				/* translators: %(languageName)s is a localized language name, %(percentTranslated)d%% is a percentage number (0-100), followed by an escaped percent sign %%. */
				sprintf( __( '(%(languageName)s is only %(percentTranslated)d%% translated)' ), {
					languageName: selectedLanguage?.name ?? '',
					percentTranslated: selectedLanguage?.calypsoPercentTranslated ?? 0,
				} ),
			type: 'boolean',
			Edit: 'checkbox',
			isVisible: () => showIncompleteLocaleControl,
		},
		{
			id: 'i18n_empathy_mode',
			label: 'Empathy mode (a8c-only)',
			type: 'boolean',
			isVisible: () => config.isEnabled( 'i18n/empathy-mode' ),
			Edit: ( { field, data: fieldData, onChange } ) => {
				const isEmpathyModeFieldDisabled =
					! fieldData.language ||
					fieldData.language === '' ||
					!! isDefaultLocale( fieldData.language );
				return (
					<CheckboxControl
						__nextHasNoMarginBottom
						checked={ isEmpathyModeFieldDisabled ? false : field.getValue( { item: fieldData } ) }
						label={ field.label }
						disabled={ isEmpathyModeFieldDisabled }
						onChange={ ( newValue ) => {
							onChange( {
								[ field.id ]: newValue,
							} );
						} }
					/>
				);
			},
		},
		{
			id: 'enable_translator',
			label: __( 'Enable the in-page translator where available' ),
			type: 'boolean',
			isVisible: ( item ) => shouldDisplayCommunityTranslator( item.language ),
			Edit: ( { field, data: fieldData, onChange } ) => {
				return (
					<CheckboxControl
						__nextHasNoMarginBottom
						checked={ field.getValue( { item: fieldData } ) }
						label={ field.label }
						onChange={ ( newValue ) => {
							onChange( {
								[ field.id ]: newValue,
							} );
						} }
						help={ createInterpolateElement(
							__( 'This allows you to help translate WordPress.com. <LearnMore/>' ),
							{
								LearnMore: (
									<Link openInNewTab href="https://translate.wordpress.com/community-translator/">
										{ __( 'Learn more' ) }
									</Link>
								),
							}
						) }
					/>
				);
			},
		},
	];

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Language' ) }
					description={ __( 'Set the display language for WordPress.com.' ) }
				/>
			}
		>
			<form onSubmit={ handleSubmit }>
				<FlashMessage id="language" message={ __( 'Language setting saved.' ) } />
				<Card>
					<CardBody>
						<Stack direction="column" gap="lg">
							<NavigationBlocker shouldBlock={ isDirty } />
							<DataForm< UserSettings >
								data={ data }
								fields={ languageFields }
								form={ languageForm }
								onChange={ ( edits: Partial< UserSettings > ) => {
									setFormData( ( current ) => ( { ...current, ...edits } ) );
								} }
							/>
							{ mutation.error && (
								<Notice status="error" isDismissible={ false }>
									{ mutation.error.message }
								</Notice>
							) }
							<div>
								<Button
									variant="primary"
									type="submit"
									accessibleWhenDisabled
									isBusy={ isSaving }
									disabled={ ! canSubmit }
								>
									{ __( 'Save' ) }
								</Button>
							</div>
						</Stack>
					</CardBody>
				</Card>
			</form>
		</PageLayout>
	);
}
