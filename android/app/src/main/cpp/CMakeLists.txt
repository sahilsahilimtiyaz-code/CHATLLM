cmake_minimum_required(VERSION 3.22.1)
project(pocketllama LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(LLAMA_CPP_DIR "${CMAKE_CURRENT_SOURCE_DIR}/llama.cpp")

if(EXISTS "${LLAMA_CPP_DIR}/CMakeLists.txt")
    set(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
    set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
    set(LLAMA_CURL OFF CACHE BOOL "" FORCE)
    set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
    set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
    set(GGML_LLAMAFILE OFF CACHE BOOL "" FORCE)

    # Enable Vulkan GPU acceleration only when glslc, Vulkan-Hpp (<vulkan/vulkan.hpp>), and API >= 29 are available
    find_program(GLSLC_EXECUTABLE glslc HINTS
        "${ANDROID_NDK}/shader-tools/linux-x86_64"
        "${ANDROID_NDK}/shader-tools/darwin-x86_64"
        "${ANDROID_NDK}/shader-tools/windows-x86_64"
    )
    find_path(VULKAN_HPP_INCLUDE_DIR vulkan/vulkan.hpp)
    if(GLSLC_EXECUTABLE AND VULKAN_HPP_INCLUDE_DIR AND ANDROID_PLATFORM_LEVEL GREATER_EQUAL 29)
        message(STATUS "PocketLLM: Enabling GGML_VULKAN with ${GLSLC_EXECUTABLE}")
        set(GGML_VULKAN ON CACHE BOOL "" FORCE)
        set(Vulkan_GLSLC_EXECUTABLE "${GLSLC_EXECUTABLE}" CACHE FILEPATH "" FORCE)
    else()
        message(STATUS "PocketLLM: Building optimized ARM64 NEON/dotprod/fp16 & x86_64 CPU backend (GGML_VULKAN=OFF)")
        set(GGML_VULKAN OFF CACHE BOOL "" FORCE)
    endif()

    if(ANDROID_ABI STREQUAL "arm64-v8a")
        set(GGML_CPU_ARM_ARCH "armv8.2-a+dotprod+fp16" CACHE STRING "" FORCE)
        add_compile_options(-march=armv8.2-a+dotprod+fp16)
    endif()

    add_subdirectory("${LLAMA_CPP_DIR}" llama_cpp_build)

    add_library(pocketllama SHARED llama_jni.cpp)
    target_compile_definitions(pocketllama PRIVATE HAVE_LLAMA_CPP=1)
    target_include_directories(pocketllama PRIVATE
        "${LLAMA_CPP_DIR}/include"
        "${LLAMA_CPP_DIR}/ggml/include"
    )
    target_link_libraries(pocketllama PRIVATE llama ggml android log)
else()
    message(WARNING "PocketLLM: llama.cpp source not found at ${LLAMA_CPP_DIR}; compiling stub JNI.")
    add_library(pocketllama SHARED llama_jni.cpp)
    target_compile_definitions(pocketllama PRIVATE HAVE_LLAMA_CPP=0)
    target_link_libraries(pocketllama PRIVATE android log)
endif()
