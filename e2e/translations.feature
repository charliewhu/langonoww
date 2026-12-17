Feature: Spanish Word Translation tooltips
	As a Reader
	I want to see English Translations for Spanish Words in the Word tooltip
	So that I can understand unfamiliar Words without leaving the Text

	Background:
		Given the application is loaded

	Scenario: Hovering a translated Word shows its Translation alongside its Word status
		Given I add content 'greeting' 'hola'
		When I navigate to '/es/texts'
		And I click 'greeting'
		And I hover over the word 'hola'
		Then the tooltip for 'hola' is visible
		And the tooltip for 'hola' shows 'Word status: unknown'
		And the tooltip for 'hola' shows 'hello, hi, hey (interj)'

	Scenario: Focusing a translated Word with the keyboard shows its Translation
		Given I add content 'greeting' 'hola'
		When I navigate to '/es/texts'
		And I click 'greeting'
		And I focus the word 'hola' with the keyboard
		Then the tooltip for 'hola' is visible
		And the tooltip for 'hola' shows 'Word status: unknown'
		And the tooltip for 'hola' shows 'hello, hi, hey (interj)'

	Scenario: A Word with multiple senses and parts of speech shows ranked Translation lines
		Given I add content 'senses' 'dos'
		When I navigate to '/es/texts'
		And I click 'senses'
		And I hover over the word 'dos'
		Then the tooltip for 'dos' is visible
		And the tooltip for 'dos' shows 'dung, excrement (n)'
		And the tooltip for 'dos' shows 'two (num)'
		And the tooltip for 'dos' lists 'dung, excrement (n)' before 'two (num)'

	Scenario: A Word with no dictionary match shows No translation
		Given I add content 'missing' 'new'
		When I navigate to '/es/texts'
		And I click 'missing'
		And I hover over the word 'new'
		Then the tooltip for 'new' is visible
		And the tooltip for 'new' shows 'Word status: unknown'
		And the tooltip for 'new' shows 'No translation'

	Scenario: Clicking a Word still cycles its status while keeping its Translation
		Given I add content 'cycle' 'hola'
		When I navigate to '/es/texts'
		And I click 'cycle'
		And I hover over the word 'hola'
		Then the tooltip for 'hola' shows 'Word status: unknown'
		And the tooltip for 'hola' shows 'hello, hi, hey (interj)'
		When I click 'hola'
		Then my known words is 1
		And my difficult words is 0
		And the tooltip for 'hola' shows 'Word status: known'
		And the tooltip for 'hola' shows 'hello, hi, hey (interj)'
		When I click 'hola'
		Then my known words is 0
		And my difficult words is 1
		And the tooltip for 'hola' shows 'Word status: difficult'
		And the tooltip for 'hola' shows 'hello, hi, hey (interj)'
		When I click 'hola'
		Then my known words is 0
		And my difficult words is 0
		And the tooltip for 'hola' shows 'Word status: unknown'
