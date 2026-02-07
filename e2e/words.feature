Feature: Words viewer
	As a user
	I want to save words
	So that I can study them

	Background:
		Given the application is loaded
		And I am offline

	Scenario Outline: Upload text <title>
		Given I add content <title> <content>
		When I navigate to '/words'
		Then <content> is visible

		Examples:
			| title   | content                 |
			| 'hola'  | 'hola amigo como estas' |
			| 'adios' | 'adios mi amor'         |
