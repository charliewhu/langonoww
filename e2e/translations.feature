Feature: Spanish Word translations
	As a Reader
	I want to see English translations for Spanish Words in the Word tooltip
	So that I can understand unfamiliar Words without leaving the Text

	Background:
		Given the application is loaded

	Scenario: Hovering a translated Word shows its Translation alongside its Word status
		Given I add content 'greeting' 'hola'
		When I click the link 'greeting'
		And I hover over the word 'hola'
		Then the tooltip for 'hola' is visible
		And the tooltip for 'hola' shows 'Word status: unknown'
		And the tooltip for 'hola' shows 'hello, hi, hey (interj)'
