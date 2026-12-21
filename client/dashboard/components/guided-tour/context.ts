import { createContext, type JSX } from 'react';

export type TourStep = {
	id: string;
	title: string;
	description: JSX.Element | string;
	skippable?: boolean;
};

type GuidedTourContextType = {
	guidedTours: TourStep[];
	currentStep: number;
	totalSteps: number;
	isCompleted: boolean;
	isSkippable?: boolean;
	startTour: () => void;
	endTour: ( isCompleted: boolean ) => void;
	previousStep: () => void;
	nextStep: () => void;
};

const defaultGuidedTourContextValue = {
	guidedTours: [],
	currentStep: 0,
	totalSteps: 0,
	isCompleted: false,
	isSkippable: false,
	startTour: () => {},
	endTour: () => {},
	previousStep: () => {},
	nextStep: () => {},
};

export const GuidedTourContext = createContext< GuidedTourContextType >(
	defaultGuidedTourContextValue
);
