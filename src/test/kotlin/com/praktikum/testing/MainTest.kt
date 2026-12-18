package com.praktikum.testing

import kotlin.test.Test
import kotlin.test.assertNotNull

class MainTest {
    @Test
    fun `entry point main tersedia`() {
        val entryPoint = ::main
        assertNotNull(entryPoint)
    }
}
