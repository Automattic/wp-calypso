import { Reader } from '@automattic/data-stores';
import { getCurrencyObject } from '@automattic/number-formatters';
import { translate as i18nTranslate } from 'i18n-calypso';
import {
	PLAN_YEARLY_FREQUENCY,
	PLAN_MONTHLY_FREQUENCY,
	PLAN_ONE_TIME_FREQUENCY,
} from 'calypso/my-sites/earn/memberships/constants';
import type { ReactNode } from 'react';

export type SiteSubscriptionDetailsProps = {
	subscriptionId: number;
	subscriberCount: number;
	dateSubscribed: string;
	siteIcon: string | null;
	name: string;
	blogId: number;
	feedId: number;
	deliveryMethods: Reader.SiteSubscriptionDeliveryMethods;
	url: string;
	paymentDetails: Reader.SiteSubscriptionPaymentDetails[];
	renderSiteIconAction?: ( blogId: number ) => ReactNode;
};

export type PaymentPlan = {
	is_comp: boolean;
	isOneTime: boolean;
	id: string;
	title: string;
	renewalPrice: string;
	rawEndDate: string | null;
};

export const isOneTimePayment = ( renew_interval: string | null ) =>
	renew_interval === null || renew_interval === PLAN_ONE_TIME_FREQUENCY;

export const getPaymentInterval = (
	renew_interval: string | null,
	translate: typeof i18nTranslate = i18nTranslate
) => {
	if ( isOneTimePayment( renew_interval ) ) {
		return translate( 'one time' );
	} else if ( renew_interval === PLAN_MONTHLY_FREQUENCY ) {
		return translate( 'per month' );
	} else if ( renew_interval === PLAN_YEARLY_FREQUENCY ) {
		return translate( 'per year' );
	}
};

export function formatRenewalPrice( renewalPrice: string, currency: string ) {
	if ( ! renewalPrice ) {
		return '';
	}

	const money = getCurrencyObject( parseFloat( renewalPrice ), currency );
	return money.integer !== '0' ? `${ money.symbol }${ money.integer } /` : '';
}
