jQuery('document').ready(function($){

	scrollTop();
	$(window).on('scroll', function(event){
		scrollTop();	
	});
	function scrollTop(){
		if ($(window).scrollTop() == 0){
			$('.bttop').fadeOut('fast');	
		}else {
			$('.bttop').fadeIn( "fast" );
		}
	}
	
	$("#bttop").on('click', function (event) {
		$('html, body').animate({scrollTop:0}, 'slow');
		return false;
	});

});