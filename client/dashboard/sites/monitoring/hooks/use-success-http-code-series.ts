import { __ } from '@wordpress/i18n';
import type { HTTPCodeSerie } from '../types';

export const useSuccessHttpCodeSeries = () => {
	const series: HTTPCodeSerie[] = [
		{
			statusCode: 200,
			label: __( '200: OK Response' ),
			showInLegend: true,
		},
		{
			statusCode: 301,
			label: __( '301: Moved Permanently' ),
			showInLegend: true,
		},
		{
			statusCode: 302,
			label: __( '302: Found' ),
			showInLegend: true,
		},
	];
	return series;
};
