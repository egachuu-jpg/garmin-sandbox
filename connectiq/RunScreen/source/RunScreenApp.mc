using Toybox.Application;

class RunScreenApp extends Application.AppBase {

    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        return [ new RunScreenView() ];
    }
}
